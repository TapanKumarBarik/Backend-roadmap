# Module 06: Numeric Formats: FP32, FP16, BF16

> **Difficulty**: Intermediate | **Estimated Time**: 50m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Floating-Point Formats**
> A floating-point number packs a sign, an exponent and a mantissa into a fixed number of bits. **Exponent bits buy range** (how huge or tiny a value can get), **mantissa bits buy precision** (how closely two neighbouring values can sit). FP16 spends 5 bits on the exponent and 10 on the mantissa, BF16 spends 8 and 7, FP32 spends 8 and 23. Networks tolerate coarse mantissas far better than they tolerate running out of range, which is why BF16 has become the default for training and serving on hardware that supports it.

---

## 1. The question this lesson answers

[Module 05](../05-calculating-a-models-memory-requirements/README.md) multiplied a parameter count by "bytes per parameter" (4, 2, 1) and called it a memory requirement. It never opened up what those bytes contain, and that matters, because two formats of the same size, FP16 and BF16, fail in opposite ways. This module answers one question: **what exactly is stored in a 32-bit or 16-bit float, and what goes wrong at the edges of each format?**

After this module you will be able to:

- Read the sign, exponent and mantissa fields of an FP32, FP16 or BF16 value and rebuild the decimal number from them by hand.
- Explain the bit-budget trade-off (range against precision) and compute a format's largest value, smallest value and step size from its layout alone.
- Predict the three numeric failures of 16-bit arithmetic: overflow to `inf`, underflow to zero, and absorption (`x + small == x`).
- Say why a matrix multiply takes 16-bit inputs but accumulates in 32 bits, and why softmax subtracts the maximum before exponentiating.
- Read a real checkpoint's `config.json` and safetensors header to see which format its weights are in, without downloading the weights.

Everything here is run, not recalled. The programs use the Python standard library (so the Run button works in your browser), with one PyTorch program on a real GPU for cross-checking. Wherever a number comes from a paper, the paper's table or section is named.

---

## 2. Visual Mental Models

### Where the 16 bits go

All three formats have the same three fields. FP32 and BF16 give the exponent the same 8 bits; FP16 and BF16 both have 16 bits in total, so they split the rest differently.

```mermaid
flowchart TD
    A["FP32: 1 sign + 8 exponent + 23 mantissa"] -- keep the top 16 bits --> B["BF16: 1 + 8 + 7<br/>same range as FP32"]
    A -- re-encode with a 5-bit exponent --> C["FP16: 1 + 5 + 10<br/>finer steps, tiny range"]
```

The same thing as a bit picture. BF16 is literally the first half of an FP32 word, which is why converting between them is cheap and why they share a range:

```text
  FP32  |S| EEEEEEEE | MMMMMMM MMMMMMMMMMMMMMMM |   1 + 8 + 23 = 32 bits
         \___________________/\________________/
          BF16 keeps this       dropped by BF16

  BF16  |S| EEEEEEEE | MMMMMMM |                     1 + 8 + 7  = 16 bits  (range of FP32)

  FP16  |S| EEEEE | MMMMMMMMMM |                     1 + 5 + 10 = 16 bits  (3 more mantissa bits, 3 fewer exponent bits)
```

### The three ways 16-bit arithmetic breaks

Almost every "mysterious" `NaN`, flat loss curve or silently wrong sum in 16-bit GPU code is one of three events. The thresholds in the diagram are FP16's; BF16 moves the first two out of reach and makes the third happen sooner.

```mermaid
flowchart TD
    OP["A 16-bit operation"] --> CHK{"Which limit<br/>does it cross?"}
    CHK -- "result above 65,504" --> OV["Overflow to inf,<br/>then inf - inf = NaN"]
    CHK -- "result below 6e-8" --> UN["Underflow:<br/>a gradient becomes 0.0"]
    CHK -- "addend below half a step" --> AB["Absorption:<br/>x + d is still x"]
```

### The range picture

One character is two powers of ten. `|` marks the smallest and the largest positive value of each format. FP16 covers about 12 orders of magnitude, FP32 and BF16 cover about 83:

```text
 value  1e-45     1e-25     1e-5      1e15      1e35
          |         |         |         |         |
 FP32     |-------------------------------------------|   1.4e-45 .. 3.4e38
 BF16       |-----------------------------------------|   9.2e-41 .. 3.4e38
 FP16                       |----|                        6.0e-8  .. 65,504
```

### The step-size picture

Between two neighbouring powers of two, every format has the same count of evenly spaced values: 8,388,608 for FP32, 1,024 for FP16, 128 for BF16. Because the interval itself doubles each time the exponent grows, the step between neighbours grows with the magnitude. Just above 1.0 the steps are:

```text
 BF16  |            |            |            |      gap 2^-7  = 0.0078125
 FP16  |  |  |  |  |  |  |  |  |  |  |  |  |  |     gap 2^-10 = 0.0009766  (8 steps per BF16 step)
 FP32  ||||||||||||||||||||||||||||||||||||||||||     gap 2^-23 = 0.00000012 (65,536 per BF16 step)
```

---

## 3. The Mechanics

### A float is scientific notation in binary

Scientific notation writes $1.234 \times 10^5$. A binary float does the same with powers of two. For a normal number:

$$\text{value} = (-1)^{\text{sign}} \times (1 + \text{mantissa} / 2^{m}) \times 2^{\,\text{exponent} - \text{bias}}$$

Here $m$ is the number of mantissa bits and the bias is $2^{e-1} - 1$ for $e$ exponent bits (127 for FP32 and BF16, 15 for FP16). The bias exists so the stored exponent can be an unsigned integer and still stand for negative powers. The leading `1.` is implicit, not stored: it is a free bit of precision.

Two exponent patterns are reserved:

- **All zeros** means zero (mantissa zero) or a **subnormal** number. A subnormal has no hidden leading 1, so values fade towards zero in steps of one fixed size instead of falling off a cliff. This is "gradual underflow".
- **All ones** means infinity (mantissa zero) or **NaN**, not a number (mantissa non-zero).

For example, the FP16 pattern `0 10001 1010000000` has exponent 17, so the power is $2^{17-15} = 4$; the mantissa `1010000000` is 640, so the factor is $1 + 640/1024 = 1.625$; the value is $1.625 \times 4 = 6.5$. Program 1 below does this for every one of the 65,536 patterns and checks the result against the standard library.

### What each format can hold

The table below is computed in Program 2 from the layouts alone, and the FP32 and FP16 rows were checked against `struct` and PyTorch. BF16 is defined in "A Study of BFLOAT16 for Deep Learning Training" (Kalamkar et al., 2019, [arXiv:1905.12322](https://arxiv.org/abs/1905.12322)), whose Table 1 lists the same three formats; it prints the BF16 maximum as `3.38e38` and gives no subnormal value for it, because BF16 hardware differs on whether it honours subnormals. The exact maximum from the layout is $3.3895 \times 10^{38}$. The two FP8 rows are from "FP8 Formats for Deep Learning" (Micikevicius et al., 2022, [arXiv:2209.05433](https://arxiv.org/abs/2209.05433)), Table 1.

| Format | Sign / exp / mantissa | Bias | Max finite | Min normal | Min subnormal | Step above 1.0 ($\epsilon$) | Exact integers up to |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| FP32 | 1 / 8 / 23 | 127 | $3.4028 \times 10^{38}$ | $1.1755 \times 10^{-38}$ | $1.4013 \times 10^{-45}$ | $2^{-23} \approx 1.19 \times 10^{-7}$ | 16,777,216 |
| FP16 | 1 / 5 / 10 | 15 | 65,504 | $6.1035 \times 10^{-5}$ | $5.9605 \times 10^{-8}$ | $2^{-10} \approx 9.77 \times 10^{-4}$ | 2,048 |
| BF16 | 1 / 8 / 7 | 127 | $3.3895 \times 10^{38}$ | $1.1755 \times 10^{-38}$ | $9.1835 \times 10^{-41}$ | $2^{-7} \approx 7.81 \times 10^{-3}$ | 256 |
| FP8 E4M3 | 1 / 4 / 3 | 7 | 448 | $2^{-6}$ | $2^{-9}$ | $2^{-3} = 0.125$ | 16 |
| FP8 E5M2 | 1 / 5 / 2 | 15 | 57,344 | $2^{-14}$ | $2^{-16}$ | $2^{-2} = 0.25$ | 8 |

### Range comes from the exponent, precision from the mantissa

- **Range.** FP16's 5-bit exponent has 30 usable normal binades (powers-of-two intervals). Its largest finite value is 65,504 and its smallest normal value about $6.1 \times 10^{-5}$; subnormals extend down to $6.0 \times 10^{-8}$ at reduced precision. FP32 and BF16 have 254 normal binades, up to $3.4 \times 10^{38}$.
- **Precision.** In the interval $[2^k, 2^{k+1})$ the step is $2^{k-m}$. The step doubles whenever the magnitude doubles. So the *relative* spacing, step divided by value, stays between $2^{-m-1}$ and $2^{-m}$ across the whole range: about 3 decimal digits for FP16, 2 for BF16, 7 for FP32. Rounding to nearest therefore makes a relative error of at most $2^{-(m+1)}$ (Lab Step 3 measures this).
- **Machine epsilon** is the step just above 1.0, $2^{-m}$. Adding less than half of it to 1.0 rounds back to 1.0. Exactly half is a tie, and ties go to the neighbour with an even last bit, which is 1.0 again.

### Rounding: to nearest even, not truncation

Converting FP32 to BF16 means dropping the low 16 bits. Two ways to do it:

- **Truncate** (just zero them). Cheap, but it always rounds towards zero, so every value is on average half a step too small and the errors add up in one direction.
- **Round to nearest even** (add half of the dropped part, plus a tie-break on the lowest kept bit, then cut). Errors have mean zero.

The BF16 paper compares both on two recommendation models (its Table 5, log loss, lower is better): rounding to nearest matches the FP32 baseline (0.44372 and 0.12520 for both) while truncation gives 0.44393 and 0.12537, which the paper calls "a tiny accuracy degradation" of about 0.02%. Lab Step 4 shows the mechanism: the mean error of truncation is exactly half a step.

### Absorption: the failure with no error message

Adding a number smaller than half the local step changes nothing. In FP16 `2048 + 1` is `2048`, because the step in $[2048, 4096)$ is 2 and `2049` falls exactly between two neighbours. Mixed Precision Training (Micikevicius et al., 2018, [arXiv:1710.03740](https://arxiv.org/abs/1710.03740), Section 3.1) states the same condition for weight updates: if the weight is at least 2048 times larger than its update, an FP16 add can lose the update completely. That is the reason for the FP32 master copy of weights in Module 07.

### Why neural networks care more about range than precision

The same paper shows a histogram of activation gradients collected over all layers of a Multibox SSD detector during FP32 training (its Figure 3): per the caption, 67% of the values are exactly zero and the non-zero ones are mostly tiny, with 2% of values in the interval $[2^{-24}, 2^{-23})$. Much of FP16's representable range sits unused while many values fall below it. That network diverged in FP16 without scaling and matched FP32 when the loss was multiplied by 8 (its Table 2: 76.9% mAP baseline, "diverges", 77.1% with loss scaling). Precision loss in the mantissa acts like small random noise that training averages away. Falling off the end of the exponent range is a hard failure. That asymmetry is the whole case for BF16.

### Accumulate wide, store narrow

Hardware matrix units multiply 16-bit inputs, add the products into a 32-bit accumulator, and round the final sum to 16 bits on the way out. The Mixed Precision Training paper (Section 3.3) reports that some networks needed FP32 accumulation of FP16 dot-products to match baseline accuracy, and that large reductions (batch-norm statistics, softmax) should be done in FP32.

```mermaid
flowchart TD
    I["Inputs: 16-bit<br/>x and w"] --> M["Products formed exactly"]
    M --> A["Accumulator: 32-bit<br/>running sum"]
    A --> S["Round once to 16-bit<br/>when the sum is stored"]
```

---

## 4. Worked Example

> [!NOTE]
> **Constructed, not a real incident.** The scenario below is invented to show the arithmetic in one place. Every number in it is computed by the programs in this lesson.

**Setup.** A team has a 7B-parameter checkpoint whose `config.json` says `"torch_dtype": "bfloat16"`. A teammate wants to serve it in FP16 "because FP16 is more precise". Two questions: how much memory does each format take, and what happens to a value the model produces that is large?

**Memory.** Mistral-7B-v0.1 has 7,241,732,096 parameters (half of the `total_size` the safetensors index lists, because every tensor is BF16; the CLI section reads that number). The program `worked.py` below prints the storage per format. FP32 needs 28.97 GB, FP16 or BF16 14.48 GB, FP8 7.24 GB. FP16 and BF16 are identical in size: the choice between them is about numerics, never about memory.

```python
import math
import random

def quantize(x, ebits, mbits):
    if x == 0:
        return x
    bias = 2 ** (ebits - 1) - 1
    e = max(math.frexp(abs(x))[1] - 1, 1 - bias)
    quantum = 2.0 ** (e - mbits)
    q = round(abs(x) / quantum) * quantum
    return math.copysign(math.inf if q > (2 - 2.0 ** -mbits) * 2.0 ** (2 ** ebits - 2 - bias) else q, x)

FMT = {"fp16": (5, 10), "bf16": (8, 7)}

# Part 1: what a number format costs in storage. 7,241,732,096 is half of total_size in the safetensors index of Mistral-7B-v0.1.
params = 14_483_464_192 // 2
print(f"Mistral-7B-v0.1: {params:,} parameters")
for name, nbytes in (("fp32", 4), ("fp16 / bf16", 2), ("fp8 (e4m3 / e5m2)", 1)):
    print(f"  {name:<18} {params * nbytes / 1e9:7.2f} GB  ({params * nbytes / 2**30:6.2f} GiB)")

# Part 2: a dot product of length 4096 (one output element of a matrix multiply), inputs ~ N(0, 1).
# (a) round the inputs, multiply exactly, accumulate wide (what a tensor core does: 16-bit in, 32-bit accumulate)
# (b) round the inputs and round the running sum to the 16-bit format after every addition
random.seed(0)
N, TRIALS = 4096, 20
print(f"\ndot product of two length-{N} vectors, mean over {TRIALS} trials")
print(f"{'format':<6} {'|exact|':>9} {'error, wide accumulate':>24} {'error, narrow accumulate':>26}")
for name, (e, m) in FMT.items():
    wide_err = narrow_err = size = 0.0
    for _ in range(TRIALS):
        a = [random.gauss(0, 1) for _ in range(N)]
        b = [random.gauss(0, 1) for _ in range(N)]
        exact = sum(x * y for x, y in zip(a, b))
        qa = [quantize(x, e, m) for x in a]
        qb = [quantize(x, e, m) for x in b]
        wide = sum(x * y for x, y in zip(qa, qb))
        narrow = 0.0
        for x, y in zip(qa, qb):
            narrow = quantize(narrow + quantize(x * y, e, m), e, m)
        size += abs(exact)
        wide_err += abs(wide - exact)
        narrow_err += abs(narrow - exact)
    print(f"{name:<6} {size / TRIALS:>9.2f} {wide_err / TRIALS:>24.4f} {narrow_err / TRIALS:>26.4f}")
```

**Output:**

```text
Mistral-7B-v0.1: 7,241,732,096 parameters
  fp32                 28.97 GB  ( 26.98 GiB)
  fp16 / bf16          14.48 GB  ( 13.49 GiB)
  fp8 (e4m3 / e5m2)     7.24 GB  (  6.74 GiB)

dot product of two length-4096 vectors, mean over 20 trials
format   |exact|   error, wide accumulate   error, narrow accumulate
fp16       51.73                   0.0150                     0.3628
bf16       44.38                   0.1339                     3.2620
```

**A large activation.** Suppose one intermediate activation of the model reaches 71,200 on some unlucky input. This is a made-up magnitude chosen to sit between the two ceilings. In BF16 it is stored as 71,168 (finite, 0.04% off). In FP16 it is `inf`, and the next layer computes `inf - inf = NaN` or `0 * inf = NaN`. Program 4 runs exactly this. No exception is raised anywhere. The output is wrong, and the only visible symptom is garbage tokens.

**A softmax.** Attention probabilities are $\exp(z_i) / \sum_j \exp(z_j)$. In FP16, $\exp(z)$ overflows when $z > \ln 65504 \approx 11.09$. A logit of 12 is unremarkable for a trained model. The numerically safe form subtracts the maximum logit first, so every exponent is at most 0 and every `exp` at most 1. Program 4 shows the naive version return `[0.0, 0.0, nan]` for logits `[10, 11, 12]` while the safe version returns the right answer to 3 digits.

**A dot product.** One element of a matrix multiply is a dot product. With two vectors of length 4,096 drawn from a standard normal (the same size as a hidden dimension of a 7B model), the error against an exact float64 result is, from the second half of `worked.py` above:

| Format | Mean $|$exact$|$ | Error: 16-bit inputs, wide accumulator | Error: 16-bit inputs, 16-bit accumulator |
| :--- | :--- | :--- | :--- |
| FP16 | 51.73 | 0.0150 | 0.3628 |
| BF16 | 44.38 | 0.1339 | 3.2620 |

Two lessons are visible. First, BF16 is about 9 times less accurate than FP16 on the same dot product with the same accumulator, which is the expected cost of 3 fewer mantissa bits, a factor of $2^3 = 8$. Second, accumulating in 16 bits costs a further factor of about 24 in both formats, which is why the hardware does not do that. Whether the 9x matters is a separate question, answered by the BF16 paper's results (BF16 training reached FP32's results in the same number of iterations on the models it tested). What the FP16 deployment would have lost, in exchange for that precision, is the whole range above 65,504.

---

## 5. Runnable Python Example

Four programs, all standard-library Python, so every block has a Run button. Every output below was pasted from a run on 2026-12-24 with Python 3.13.

### Program 1: the bits of a float, rebuilt from the formula

`struct` can pack a float as IEEE binary32 (`f`) or binary16 (`e`), but has no BF16. BF16 is the top 16 bits of the FP32 word, rounded to nearest even by adding `0x7FFF` plus the lowest kept bit before cutting. The program prints the three fields of four values in all three formats, rebuilds each number from the fields with the formula above, then checks that formula against the standard library on all 65,536 FP16 patterns and all 65,536 BF16 patterns.

```python
import struct

# Look inside FP32, FP16 and BF16 with the standard library only.
# FP32 and FP16 come from struct ('f' and 'e' are IEEE binary32 and binary16). BF16 is the top 16 bits of an
# FP32, rounded to nearest even by adding half of the dropped part before cutting.

def bits32(x):
    return struct.unpack(">I", struct.pack(">f", x))[0]

def bits16(x):
    return struct.unpack(">H", struct.pack(">e", x))[0]

def bf16_bits(x):
    u = bits32(x)
    return ((u + 0x7FFF + ((u >> 16) & 1)) >> 16) & 0xFFFF

SPEC = {"fp32": (8, 23), "fp16": (5, 10), "bf16": (8, 7)}

def fields(pattern, fmt):
    e, m = SPEC[fmt]
    s = f"{pattern:0{1 + e + m}b}"
    return s[0], s[1:1 + e], s[1 + e:]

def decode(sign, exp, man, fmt):
    ebits, mbits = SPEC[fmt]
    bias = 2 ** (ebits - 1) - 1
    e, m = int(exp, 2), int(man, 2)
    sgn = -1.0 if sign == "1" else 1.0
    if e == 2 ** ebits - 1:
        return sgn * float("inf") if m == 0 else float("nan")
    if e == 0:                                   # subnormal: no hidden 1
        return sgn * (m / 2 ** mbits) * 2.0 ** (1 - bias)
    return sgn * (1 + m / 2 ** mbits) * 2.0 ** (e - bias)

def pattern_of(x, fmt):
    return {"fp32": bits32, "fp16": bits16, "bf16": bf16_bits}[fmt](x)

print("value        fmt  sign exponent  mantissa                 rebuilt from the fields")
for x in (1.0, -2.5, 0.1, 65504.0):
    for fmt in ("fp32", "fp16", "bf16"):
        s, e, m = fields(pattern_of(x, fmt), fmt)
        print(f"{x:<12} {fmt}  {s}    {e:<9} {m:<23}  {decode(s, e, m, fmt)!r}")
    print()

# Exhaustive check: all 65,536 FP16 patterns against struct, all 65,536 BF16 patterns against FP32.
bad16 = bad_bf = 0
for p in range(2 ** 16):
    s, e, m = fields(p, "fp16")
    mine = decode(s, e, m, "fp16")
    ref = struct.unpack(">e", struct.pack(">H", p))[0]
    bad16 += not (mine == ref or (mine != mine and ref != ref))
    s, e, m = fields(p, "bf16")
    mine = decode(s, e, m, "bf16")
    ref = struct.unpack(">f", struct.pack(">I", p << 16))[0]
    bad_bf += not (mine == ref or (mine != mine and ref != ref))
print("fp16 patterns where the formula and struct disagree:", bad16, "of 65536")
print("bf16 patterns where the formula and the FP32 reading disagree:", bad_bf, "of 65536")

print("\nspecial FP16 patterns")
for name, p in (("+0", 0x0000), ("-0", 0x8000), ("smallest subnormal", 0x0001), ("largest subnormal", 0x03FF),
                ("smallest normal", 0x0400), ("largest finite", 0x7BFF), ("+inf", 0x7C00), ("a NaN", 0x7E00)):
    s, e, m = fields(p, "fp16")
    print(f"  {name:<19} 0x{p:04X}  {s} {e} {m}  = {decode(s, e, m, 'fp16')!r}")
```

**Output:**

```text
value        fmt  sign exponent  mantissa                 rebuilt from the fields
1.0          fp32  0    01111111  00000000000000000000000  1.0
1.0          fp16  0    01111     0000000000               1.0
1.0          bf16  0    01111111  0000000                  1.0

-2.5         fp32  1    10000000  01000000000000000000000  -2.5
-2.5         fp16  1    10000     0100000000               -2.5
-2.5         bf16  1    10000000  0100000                  -2.5

0.1          fp32  0    01111011  10011001100110011001101  0.10000000149011612
0.1          fp16  0    01011     1001100110               0.0999755859375
0.1          bf16  0    01111011  1001101                  0.10009765625

65504.0      fp32  0    10001110  11111111110000000000000  65504.0
65504.0      fp16  0    11110     1111111111               65504.0
65504.0      bf16  0    10001111  0000000                  65536.0

fp16 patterns where the formula and struct disagree: 0 of 65536
bf16 patterns where the formula and the FP32 reading disagree: 0 of 65536

special FP16 patterns
  +0                  0x0000  0 00000 0000000000  = 0.0
  -0                  0x8000  1 00000 0000000000  = -0.0
  smallest subnormal  0x0001  0 00000 0000000001  = 5.960464477539063e-08
  largest subnormal   0x03FF  0 00000 1111111111  = 6.097555160522461e-05
  smallest normal     0x0400  0 00001 0000000000  = 6.103515625e-05
  largest finite      0x7BFF  0 11110 1111111111  = 65504.0
  +inf                0x7C00  0 11111 0000000000  = inf
  a NaN               0x7E00  0 11111 1000000000  = nan
```

Read the rows. `1.0` is exponent `01111111` = 127 = the bias, so the power is $2^0$, with an all-zero mantissa. `0.1` is not exactly representable in any format: FP32 stores `0.10000000149`, FP16 `0.09997559`, BF16 `0.10009766`. `65504`, the largest finite FP16 value, does not survive BF16: it rounds *up* to `65536` because BF16 has only 7 mantissa bits. The special-pattern table at the end is worth a second look: the smallest subnormal is `5.96e-08` (this is the "any value below $2^{-24}$ becomes zero" threshold from the Mixed Precision paper) and the next pattern up after the largest finite value, `0x7C00`, is `inf`.

<!-- play: genai-bit-fields -->

### Program 2: one rounding function for every format

You can write a rounding function from the layout alone: find the binade of the value, compute the step $2^{e - m}$, round the value to a whole number of steps with ties to even, and turn anything above the largest finite value into infinity. The same function, given `(ebits, mbits)`, covers FP32, FP16, BF16 and both FP8 formats. The program first validates it against `struct` and a bit trick on 200,000 random numbers, prints the format table, and then shows what happens to the same numbers in each format.

```python
import math
import random
import struct

# One rounding function for every format, written from the layout alone: round a Python float to the nearest
# value that a (sign, ebits, mbits) float can hold, ties to even, subnormals included.

def quantize(x, ebits, mbits, e4m3fn=False):
    if x != x or x in (math.inf, -math.inf) or x == 0:
        return x
    bias = 2 ** (ebits - 1) - 1
    emin = 1 - bias
    top = 2 ** ebits - 1 - bias if e4m3fn else 2 ** ebits - 2 - bias    # largest unbiased exponent
    biggest = (2 - 2.0 ** -mbits * (2 if e4m3fn else 1)) * 2.0 ** top   # E4M3 FN gives up the top mantissa code
    a = abs(x)
    e = max(math.frexp(a)[1] - 1, emin)           # a = 1.f * 2**e  (or a subnormal when e is pinned to emin)
    quantum = 2.0 ** (e - mbits)                  # spacing of the format at this magnitude
    q = round(a / quantum) * quantum              # Python's round() is round-half-to-even
    if q > biggest:
        q = math.nan if e4m3fn else math.inf      # E4M3 FN has no infinity
    return math.copysign(q, x)

FORMATS = {"fp32": (8, 23), "fp16": (5, 10), "bf16": (8, 7), "e5m2": (5, 2), "e4m3": (4, 3)}

def q(x, fmt):
    return quantize(x, *FORMATS[fmt], e4m3fn=(fmt == "e4m3"))

# 1. Validate against references that are not mine: struct for FP16 and FP32, a bit trick for BF16.
random.seed(0)
xs = [10 ** random.uniform(-9, 4.8) * random.choice((-1, 1)) for _ in range(200_000)]
xs = [x for x in xs if abs(x) < 65519]                    # struct refuses values that would round to inf
ref16 = sum(struct.unpack(">e", struct.pack(">e", x))[0] != q(x, "fp16") for x in xs)
def bf16_trick(x):
    u = struct.unpack(">I", struct.pack(">f", x))[0]
    u = ((u + 0x7FFF + ((u >> 16) & 1)) >> 16) << 16
    return struct.unpack(">f", struct.pack(">I", u & 0xFFFFFFFF))[0]
x32 = [struct.unpack(">f", struct.pack(">f", x))[0] for x in xs]       # BF16 conversion starts from an FP32
refbf = sum(bf16_trick(x) != q(x, "bf16") for x in x32)
ref32 = sum(struct.unpack(">f", struct.pack(">f", x))[0] != q(x, "fp32") for x in xs)
print(f"{len(xs):,} random values: mismatches vs struct fp16 = {ref16}, vs bit-trick bf16 = {refbf}, vs struct fp32 = {ref32}")

# 2. The format table, from the layout.
print(f"\n{'format':<6} {'s/e/m':<7} {'max finite':>12} {'min normal':>12} {'min subnormal':>14} {'epsilon':>10} {'digits':>7}")
for name, (e, m) in FORMATS.items():
    bias = 2 ** (e - 1) - 1
    fn = name == "e4m3"
    top = 2 ** e - 1 - bias if fn else 2 ** e - 2 - bias
    mx = (2 - 2.0 ** -m * (2 if fn else 1)) * 2.0 ** top
    print(f"{name:<6} 1/{e}/{m:<4} {mx:>12.5g} {2.0 ** (1 - bias):>12.5g} {2.0 ** (1 - bias - m):>14.5g} {2.0 ** -m:>10.3g} {-math.log10(2.0 ** -m):>7.1f}")

# 3. What happens to the same numbers in each format (relative error, or what the number turned into).
print(f"\n{'x':>10} | " + " | ".join(f"{n:>16}" for n in FORMATS if n != "fp32"))
for x in (1e-9, 3e-8, 1e-7, 1e-5, 0.1, 1.0, 3.14159265, 100.0, 300.0, 5e3, 7e4, 1e6, 1e30, 1e39):
    cells = []
    for n in FORMATS:
        if n == "fp32":
            continue
        y = q(x, n)
        cells.append("overflow" if y != y or abs(y) == math.inf else "underflow to 0" if y == 0 else f"{abs(y - x) / x:.2e}")
    print(f"{x:>10.3g} | " + " | ".join(f"{c:>16}" for c in cells))
```

**Output:**

```text
200,000 random values: mismatches vs struct fp16 = 0, vs bit-trick bf16 = 0, vs struct fp32 = 0

format s/e/m     max finite   min normal  min subnormal    epsilon  digits
fp32   1/8/23     3.4028e+38   1.1755e-38     1.4013e-45   1.19e-07     6.9
fp16   1/5/10          65504   6.1035e-05     5.9605e-08   0.000977     3.0
bf16   1/8/7      3.3895e+38   1.1755e-38     9.1835e-41    0.00781     2.1
e5m2   1/5/2           57344   6.1035e-05     1.5259e-05       0.25     0.6
e4m3   1/4/3             448     0.015625      0.0019531      0.125     0.9

         x |             fp16 |             bf16 |             e5m2 |             e4m3
     1e-09 |   underflow to 0 |         3.19e-03 |   underflow to 0 |   underflow to 0
     3e-08 |         9.87e-01 |         1.17e-03 |   underflow to 0 |   underflow to 0
     1e-07 |         1.92e-01 |         1.17e-03 |   underflow to 0 |   underflow to 0
     1e-05 |         1.36e-03 |         1.36e-03 |         5.26e-01 |   underflow to 0
       0.1 |         2.44e-04 |         9.77e-04 |         6.25e-02 |         1.56e-02
         1 |         0.00e+00 |         0.00e+00 |         0.00e+00 |         0.00e+00
      3.14 |         3.08e-04 |         3.08e-04 |         4.51e-02 |         3.45e-02
       100 |         0.00e+00 |         0.00e+00 |         4.00e-02 |         4.00e-02
       300 |         0.00e+00 |         0.00e+00 |         6.67e-02 |         4.00e-02
     5e+03 |         0.00e+00 |         1.60e-03 |         2.40e-02 |         overflow
     7e+04 |         overflow |         2.06e-03 |         overflow |         overflow
     1e+06 |         overflow |         5.76e-04 |         overflow |         overflow
     1e+30 |         overflow |         2.56e-04 |         overflow |         overflow
     1e+39 |         overflow |         overflow |         overflow |         overflow
```

The first line is the important one: zero mismatches against three independent references on 200,000 values spread over 14 orders of magnitude, so the function really is the format. Then read the table of relative errors. For `0.1`, FP16's error is $2.4 \times 10^{-4}$ and BF16's $9.8 \times 10^{-4}$, four times larger (the two worst-case bounds differ by a factor of 8, but the actual error depends on where 0.1 happens to fall between two neighbours). At `3e-8` FP16 returns the smallest subnormal `5.96e-08` and the error is 99%: the number is "stored", but it means almost nothing. At `1e-9` FP16 gives zero. At `7e4` FP16 overflows while BF16 holds the value with 0.2% error. The two FP8 columns are the same function with fewer bits: E4M3 has a ceiling of 448 and E5M2 of 57,344, and on ordinary values such as 0.1, 3.14 or 100 they are off by 1.6% to 6%, which is why FP8 training needs per-tensor scale factors (FP8 paper, Section 2).

### Program 3: absorption, accumulation and Kahan summation

This program uses the same function to measure the step size at several magnitudes, to find where a running sum of 1.0 stops growing, to sum 10,000 copies of 0.1 three ways, and to show that a small update next to a large weight vanishes. The three ways to sum are a naive running sum rounded to the format after every addition, a wide accumulator (inputs rounded to 16 bits, sum kept in float64), and Kahan's compensated summation, which carries the lost low-order part of each addition into the next.

```python
import math

def quantize(x, ebits, mbits):                      # same rounding function as the previous program, shortened
    if x != x or abs(x) == math.inf or x == 0:
        return x
    bias = 2 ** (ebits - 1) - 1
    e = max(math.frexp(abs(x))[1] - 1, 1 - bias)
    quantum = 2.0 ** (e - mbits)
    q = round(abs(x) / quantum) * quantum
    return math.copysign(math.inf if q > (2 - 2.0 ** -mbits) * 2.0 ** (2 ** ebits - 2 - bias) else q, x)

FMT = {"fp32": (8, 23), "fp16": (5, 10), "bf16": (8, 7)}
def r(x, f): return quantize(x, *FMT[f])

print("spacing between neighbouring numbers (one ULP) at several magnitudes")
print(f"{'x':>10} {'fp32':>12} {'fp16':>12} {'bf16':>12}")
for x in (1, 16, 256, 2048, 4096, 60000, 1e6):
    row = []
    for f, (e, m) in FMT.items():
        k = math.floor(math.log2(x))
        row.append("overflow" if f == "fp16" and x > 65504 else f"{2.0 ** (k - m):.4g}")
    print(f"{x:>10g} " + " ".join(f"{c:>12}" for c in row))

print("\nrunning sum of 1.0, where does it stop? (the sum is rounded to the format after every addition)")
for f in ("fp16", "bf16"):
    s, n = 0.0, 0
    while True:
        t = r(s + 1.0, f)
        if t == s:
            break
        s, n = t, n + 1
    print(f"  {f}: stuck at {s:,.0f} after {n:,} additions; adding 1.0 to it returns {r(s + 1.0, f):,.0f}")
print(f"  fp32: 16,777,216 + 1.0 = {r(16_777_216.0 + 1.0, 'fp32'):,.0f} (stuck from 2^24 on, 16.7 million additions away)")

print("\nsum of 10,000 copies of 0.1 (exact answer 1000, each 0.1 first rounded to the input format)")
for f in ("fp32", "fp16", "bf16"):
    x = r(0.1, f)
    naive = 0.0
    for _ in range(10_000):
        naive = r(naive + x, f)                       # accumulate in the same narrow format
    wide = 0.0
    for _ in range(10_000):
        wide += x                                      # accumulate in float64, round the inputs only
    kahan, c = 0.0, 0.0
    for _ in range(10_000):                           # Kahan: carry the rounding error to the next add
        y = r(x - c, f)
        t = r(kahan + y, f)
        c = r(r(t - kahan, f) - y, f)
        kahan = t
    print(f"  {f}: input 0.1 stored as {x:.10f} | naive narrow sum {naive:>10.4f} | wide accumulator {wide:>10.4f} | Kahan narrow {kahan:>10.4f}")

print("\na small update next to a big weight: w = 1.0, update u, does r(w + u) change w?")
for f in ("fp16", "bf16", "fp32"):
    m = FMT[f][1]
    for u in (2.0 ** -(m + 2), 2.0 ** -(m + 1), 2.0 ** -m):
        print(f"  {f}: u = 2^-{m + (2 if u < 2.0 ** -(m + 1) else 1 if u < 2.0 ** -m else 0)} = {u:.3e} -> w becomes {r(1.0 + u, f)!r}")
```

**Output:**

```text
spacing between neighbouring numbers (one ULP) at several magnitudes
         x         fp32         fp16         bf16
         1    1.192e-07    0.0009766     0.007812
        16    1.907e-06      0.01562        0.125
       256    3.052e-05         0.25            2
      2048    0.0002441            2           16
      4096    0.0004883            4           32
     60000     0.003906           32          256
     1e+06       0.0625     overflow         4096

running sum of 1.0, where does it stop? (the sum is rounded to the format after every addition)
  fp16: stuck at 2,048 after 2,048 additions; adding 1.0 to it returns 2,048
  bf16: stuck at 256 after 256 additions; adding 1.0 to it returns 256
  fp32: 16,777,216 + 1.0 = 16,777,216 (stuck from 2^24 on, 16.7 million additions away)

sum of 10,000 copies of 0.1 (exact answer 1000, each 0.1 first rounded to the input format)
  fp32: input 0.1 stored as 0.1000000015 | naive narrow sum   999.9029 | wide accumulator  1000.0000 | Kahan narrow  1000.0000
  fp16: input 0.1 stored as 0.0999755859 | naive narrow sum   256.0000 | wide accumulator   999.7559 | Kahan narrow  1000.0000
  bf16: input 0.1 stored as 0.1000976562 | naive narrow sum    32.0000 | wide accumulator  1000.9766 | Kahan narrow  1004.0000

a small update next to a big weight: w = 1.0, update u, does r(w + u) change w?
  fp16: u = 2^-12 = 2.441e-04 -> w becomes 1.0
  fp16: u = 2^-11 = 4.883e-04 -> w becomes 1.0
  fp16: u = 2^-10 = 9.766e-04 -> w becomes 1.0009765625
  bf16: u = 2^-9 = 1.953e-03 -> w becomes 1.0
  bf16: u = 2^-8 = 3.906e-03 -> w becomes 1.0
  bf16: u = 2^-7 = 7.812e-03 -> w becomes 1.0078125
  fp32: u = 2^-25 = 2.980e-08 -> w becomes 1.0
  fp32: u = 2^-24 = 5.960e-08 -> w becomes 1.0
  fp32: u = 2^-23 = 1.192e-07 -> w becomes 1.0000001192092896
```

The first table is the "elastic ruler": the FP16 step grows from 0.001 at 1 to 32 at 60,000, and the BF16 step reaches 256 there. The running sum stalls at exactly 2,048 in FP16 and 256 in BF16, matching $2^{m+1}$: once the step is 2 (or larger), adding 1.0 is a tie that rounds back to the even neighbour, forever. The FP32 stall point is 16,777,216, so an FP32 counter is exact up to 16.7 million increments and silently wrong after (shown directly, without looping 16 million times).

The 0.1 sums show the three behaviours side by side. The naive sums are far off: FP32 reaches 999.90 (about 0.1 off after 10,000 additions), FP16 stalls at 256 because 0.0999756 added to 256 is below half the step of 0.25, and BF16 stalls at 32. A wide accumulator recovers the sum of the *rounded inputs* (999.76 in FP16, 1000.98 in BF16), so the remaining error is the rounding of each 0.1, not the addition. Kahan summation also works with narrow arithmetic, giving 1000.0 in FP16, but in BF16 it lands on 1004, within one step (4 at that size) of the wide-accumulator result 1000.98. It does not repair the format, it only stops the additions from compounding. The last table shows the optimiser-relevant version: with `w = 1.0` an FP16 update of $2^{-11}$ does nothing and one of $2^{-10}$ moves the weight. Module 07 uses exactly this fact.

### Program 4: overflow, softmax and the NaN chain

```python
import math
import struct

def fp16(x):
    """Round to FP16; struct raises on overflow, so turn that into inf like hardware does."""
    try:
        return struct.unpack(">e", struct.pack(">e", x))[0]
    except OverflowError:
        return math.inf if x > 0 else -math.inf

def bf16(x):
    u = struct.unpack(">I", struct.pack(">f", x))[0]
    u = ((u + 0x7FFF + ((u >> 16) & 1)) >> 16) << 16
    return struct.unpack(">f", struct.pack(">I", u))[0]

def div(a, b):
    """IEEE division: 0/0 and inf/inf are NaN instead of an exception."""
    if b == 0:
        return math.nan if a == 0 or a != a else math.copysign(math.inf, a)
    if abs(a) == math.inf and abs(b) == math.inf:
        return math.nan
    return fp16(a / b)

def exp16(z):
    return fp16(math.exp(z))                        # computed exactly, then stored as an FP16 number

def softmax_naive(zs):
    es = [exp16(z) for z in zs]
    s = fp16(sum(es))                               # the denominator is also an FP16 number
    return [div(e, s) for e in es]

def softmax_stable(zs):
    m = max(zs)
    es = [exp16(z - m) for z in zs]                 # every exponent is <= 0, so every exp is <= 1
    s = fp16(sum(es))
    return [div(e, s) for e in es]

print("the logit at which exp() stops fitting in FP16:", f"ln(65504) = {math.log(65504):.4f}")
print(f"exp(11.0) = {exp16(11.0)}   exp(11.09) = {exp16(11.09)}   exp(11.1) = {exp16(11.1)}   exp(12) = {exp16(12.0)}")

for zs in ([10, 11, 12], [1, 2, 3], [100, 101, 102], [-100, -101, -102]):
    print(f"\nlogits {zs}")
    print("  naive FP16 :", softmax_naive(zs))
    print("  stable FP16:", softmax_stable(zs))
    ex = [math.exp(z - max(zs)) for z in zs]
    print("  exact      :", [round(e / sum(ex), 4) for e in ex])

print("\nan activation that BF16 holds and FP16 cannot (a constructed value, 71,200):")
a = 71_200.0
print(f"  as bf16: {bf16(a):,.0f} (finite)   as fp16: {fp16(a)}")
x = fp16(a)
print("  inf - inf =", x - x, "  0 * inf =", 0.0 * x, "  inf / inf =", div(x, x))
```

**Output:**

```text
the logit at which exp() stops fitting in FP16: ln(65504) = 11.0899
exp(11.0) = 59872.0   exp(11.09) = 65504.0   exp(11.1) = inf   exp(12) = inf

logits [10, 11, 12]
  naive FP16 : [0.0, 0.0, nan]
  stable FP16: [0.090087890625, 0.2447509765625, 0.66552734375]
  exact      : [0.09, 0.2447, 0.6652]

logits [1, 2, 3]
  naive FP16 : [0.090087890625, 0.244873046875, 0.6650390625]
  stable FP16: [0.090087890625, 0.2447509765625, 0.66552734375]
  exact      : [0.09, 0.2447, 0.6652]

logits [100, 101, 102]
  naive FP16 : [nan, nan, nan]
  stable FP16: [0.090087890625, 0.2447509765625, 0.66552734375]
  exact      : [0.09, 0.2447, 0.6652]

logits [-100, -101, -102]
  naive FP16 : [nan, nan, nan]
  stable FP16: [0.66552734375, 0.2447509765625, 0.090087890625]
  exact      : [0.6652, 0.2447, 0.09]

an activation that BF16 holds and FP16 cannot (a constructed value, 71,200):
  as bf16: 71,168 (finite)   as fp16: inf
  inf - inf = nan   0 * inf = nan   inf / inf = nan
```

The first line is the key number: `exp()` stops fitting in FP16 at a logit of 11.09. Logits `[10, 11, 12]` are ordinary and the naive FP16 softmax returns `[0.0, 0.0, nan]`, wrong in every position: the largest exponential is `inf`, the sum is `inf`, the first two probabilities become `x / inf = 0` and the third is `inf / inf`. With the maximum subtracted, the output is within 0.001 of the exact result. The stable version also fixes the last case, large *negative* logits, where the naive form underflows every exponential to zero and gets `0 / 0`. The final block is the 71,200 activation of the worked example.

---

## 6. Practical CLI Workflows

A practitioner rarely loads a checkpoint to find out what format it is in. Two small files answer it: `config.json`, which records the dtype the model was saved in, and the first few kilobytes of a `.safetensors` weight file, which hold a JSON header listing every tensor's dtype, shape and byte range. Everything below was run on 2026-12-24 against public repositories on the Hugging Face Hub, and no weights were downloaded.

### Read the dtype a model was saved in

`torch_dtype` in `config.json` is the format the weights were stored in, and the default the loader uses with `torch_dtype="auto"`. A missing field says nothing by itself; the weight file's header (next block) is the proof.

```python
import json
import sys

# usage: python dtype_of.py config1.json config2.json ...   (config.json files fetched with curl; no weights involved)
if len(sys.argv) < 2:
    print("usage: python dtype_of.py config.json [config.json ...]")
for path in sys.argv[1:]:
    c = json.load(open(path))
    print(f"{path:<24} torch_dtype = {c.get('torch_dtype')!s:<10} model_type = {c.get('model_type')}")
```

```bash
for m in mistralai/Mistral-7B-v0.1 tiiuae/falcon-7b EleutherAI/pythia-160m facebook/opt-125m openai-community/gpt2; do
  curl -sL https://huggingface.co/$m/raw/main/config.json -o cfg_$(basename $m).json
done
python dtype_of.py cfg_Mistral-7B-v0.1.json cfg_falcon-7b.json cfg_pythia-160m.json cfg_opt-125m.json cfg_gpt2.json
```

```text
cfg_Mistral-7B-v0.1.json torch_dtype = bfloat16   model_type = mistral
cfg_falcon-7b.json       torch_dtype = bfloat16   model_type = falcon
cfg_pythia-160m.json     torch_dtype = float16    model_type = gpt_neox
cfg_opt-125m.json        torch_dtype = float16    model_type = opt
cfg_gpt2.json            torch_dtype = None       model_type = gpt2
```

Two of these (Mistral-7B and Falcon-7B) are BF16 checkpoints, two (Pythia-160M, OPT-125M) are FP16, and GPT-2 has no `torch_dtype` entry (its weight header below shows F32). The config tells you what the authors saved, not what the model is safe in: a BF16 checkpoint is not guaranteed to survive a cast to FP16 (Scenario 2).

### Read the dtypes in the weight file

A `.safetensors` file starts with 8 bytes (a little-endian integer, the header length), then a JSON header, then the raw bytes. One `curl` range request of 200,000 bytes is more than any of these headers need.

```python
import json
import struct
import sys
from collections import defaultdict
from math import prod

# usage: python st_dtypes.py head.bin
# head.bin holds the first bytes of a .safetensors file: 8 bytes (little-endian header length),
# then a JSON header listing every tensor's dtype, shape and byte range. The weights themselves come later in the file.
if len(sys.argv) < 2:
    sys.exit("usage: python st_dtypes.py head.bin")
raw = open(sys.argv[1], "rb").read()
n = struct.unpack("<Q", raw[:8])[0]
header = json.loads(raw[8:8 + n])
count, nbytes, numel = defaultdict(int), defaultdict(int), defaultdict(int)
for name, t in header.items():
    if name == "__metadata__":
        continue
    lo, hi = t["data_offsets"]
    count[t["dtype"]] += 1
    nbytes[t["dtype"]] += hi - lo
    numel[t["dtype"]] += prod(t["shape"])
print(f"header is {n:,} bytes long")
for d in count:
    print(f"{d:<5} {count[d]:>4} tensors  {numel[d]:>14,} numbers  {nbytes[d]:>16,} bytes  ({nbytes[d] / numel[d]:.0f} bytes each)")
```

```bash
# the first 200,000 bytes of three weight files: enough to contain each header
curl -sL -r 0-199999 https://huggingface.co/mistralai/Mistral-7B-v0.1/resolve/main/model-00001-of-00002.safetensors -o head_mistral.bin
curl -sL -r 0-199999 https://huggingface.co/EleutherAI/pythia-160m/resolve/main/model.safetensors -o head_pythia.bin
curl -sL -r 0-199999 https://huggingface.co/openai-community/gpt2/resolve/main/model.safetensors -o head_gpt2.bin
for f in mistral pythia gpt2; do echo "-- $f"; python st_dtypes.py head_$f.bin; done
# the size the index claims for the whole 7B model, in bytes
curl -sL https://huggingface.co/mistralai/Mistral-7B-v0.1/raw/main/model.safetensors.index.json | python -c "import json,sys; print('index total_size =', json.load(sys.stdin)['metadata']['total_size'])"
```

```text
-- mistral
header is 23,608 bytes long
BF16   203 tensors   4,971,479,040 numbers     9,942,958,080 bytes  (2 bytes each)
-- pythia
header is 20,936 bytes long
F16    172 tensors     162,323,052 numbers       324,646,104 bytes  (2 bytes each)
U8      12 tensors      50,331,648 numbers        50,331,648 bytes  (1 bytes each)
-- gpt2
header is 14,283 bytes long
F32    160 tensors     137,022,720 numbers       548,090,880 bytes  (4 bytes each)
index total_size = 14483464192
```

The headers agree with the configs: Mistral's first shard is 203 BF16 tensors, 4,971,479,040 numbers at 2 bytes each. Pythia-160M is FP16 except for 12 tensors of dtype `U8` (unsigned 8-bit integers, 50,331,648 numbers: the tensors are named `gpt_neox.layers.N.attention.bias` and have shape `[1, 1, 2048, 2048]`, the size of a 2,048 by 2,048 mask, so they are buffers and not weights), and GPT-2 is entirely F32 at 4 bytes per number. The last line confirms the number used in the worked example: `total_size` is 14,483,464,192 bytes, and at 2 bytes per BF16 number that is 7,241,732,096 parameters. This "bytes divided by bytes-per-number" is the quickest honest parameter count for a checkpoint.

### Check what your own GPU supports

```bash
nvidia-smi --query-gpu=name,compute_cap,memory.total,driver_version --format=csv
```

```text
name, compute_cap, memory.total [MiB], driver_version
NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU, 12.0, 6113 MiB, 621.47
```

On this machine (an RTX PRO 500 Blackwell laptop GPU with 6,113 MiB of memory, compute capability 12.0) PyTorch reports `bf16 supported: True` (next block). BF16 Tensor Core support came with the Ampere generation: NVIDIA's A100 datasheet (June 2021 edition, read 2026-12-24) lists BFLOAT16 and FP16 Tensor Core at the same 312 TFLOPS (624 with sparsity) and TF32 at half of that, 156 TFLOPS. Hardware equal in speed means BF16 costs you nothing in throughput on Ampere and newer.

### Cross-check the from-scratch function with PyTorch, on the GPU

The next program needs PyTorch (it was run with torch 2.14.1 built for CUDA 13.0 on the machine above, one run on 2026-12-24), so it is a plain block with no Run button. It does three things: it prints `torch.finfo` for five dtypes; it rounds 100,000 random numbers to BF16, FP16, FP8 E5M2 and FP8 E4M3 with PyTorch and with the function from Program 2 and counts disagreements; and it multiplies two 1,024 x 1,024 matrices on the GPU in each format and compares the result with float64.

```python
import math
import random

import torch

print("torch", torch.__version__, "| cuda available:", torch.cuda.is_available())
if torch.cuda.is_available():
    print("device:", torch.cuda.get_device_name(0), "| capability", torch.cuda.get_device_capability(0),
          "| bf16 supported:", torch.cuda.is_bf16_supported())

print(f"\n{'dtype':<22} {'bits':>4} {'max':>12} {'tiny (min normal)':>18} {'eps':>10} {'resolution':>11}")
for dt in (torch.float32, torch.float16, torch.bfloat16, torch.float8_e5m2, torch.float8_e4m3fn):
    i = torch.finfo(dt)
    print(f"{str(dt):<22} {i.bits:>4} {i.max:>12.5g} {i.tiny:>18.5g} {i.eps:>10.3g} {i.resolution:>11.0e}")

# Does the lesson's from-scratch rounding function agree with torch's casts?
def quantize(x, ebits, mbits, e4m3fn=False):
    if x != x or abs(x) == math.inf or x == 0:
        return x
    bias = 2 ** (ebits - 1) - 1
    top = 2 ** ebits - 1 - bias if e4m3fn else 2 ** ebits - 2 - bias
    biggest = (2 - 2.0 ** -mbits * (2 if e4m3fn else 1)) * 2.0 ** top
    e = max(math.frexp(abs(x))[1] - 1, 1 - bias)
    quantum = 2.0 ** (e - mbits)
    q = round(abs(x) / quantum) * quantum
    if q > biggest:
        q = biggest if e4m3fn else math.inf          # torch's cast saturates E4M3FN at 448 instead of giving NaN
    return math.copysign(q, x)

random.seed(1)
xs = [10 ** random.uniform(-9, 5) * random.choice((-1, 1)) for _ in range(100_000)]
t = torch.tensor(xs, dtype=torch.float32)                  # the FP32 value is what a GPU would convert from
x32 = t.tolist()
print("\n100,000 random values, mismatches between my rounding function and torch's cast:")
for name, dt, (e, m), fn in (("bf16", torch.bfloat16, (8, 7), False), ("fp16", torch.float16, (5, 10), False),
                             ("e5m2", torch.float8_e5m2, (5, 2), False), ("e4m3fn", torch.float8_e4m3fn, (4, 3), True)):
    theirs = t.to(dt).to(torch.float32).tolist()
    bad = 0
    for x, y in zip(x32, theirs):
        mine = quantize(x, e, m, fn)
        bad += not (mine == y or (mine != mine and y != y))
    print(f"  {name:<7} {bad}")

# Matrix multiply on the GPU (or CPU if there is none): inputs rounded to each format, product compared with float64.
dev = "cuda" if torch.cuda.is_available() else "cpu"
torch.backends.cuda.matmul.allow_tf32 = False
g = torch.Generator().manual_seed(0)
n = 1024
A = torch.randn(n, n, generator=g, dtype=torch.float64)
B = torch.randn(n, n, generator=g, dtype=torch.float64)
ref = A @ B
print(f"\n{n}x{n} matmul on {dev}, entries ~ N(0,1), relative error ||C - C64|| / ||C64||")
for name, dt in (("fp32", torch.float32), ("bf16", torch.bfloat16), ("fp16", torch.float16)):
    C = (A.to(dev).to(dt) @ B.to(dev).to(dt)).to(torch.float64).cpu()
    print(f"  {name}: {((C - ref).norm() / ref.norm()).item():.3e}")

print("\nsame matmul, but every entry is 20 (so every output is 20*20*4096 = 1,638,400):")
a = torch.full((8, 4096), 20.0, device=dev)
b = torch.full((4096, 8), 20.0, device=dev)
for name, dt in (("fp32", torch.float32), ("bf16", torch.bfloat16), ("fp16", torch.float16)):
    c = a.to(dt) @ b.to(dt)
    print(f"  {name}: first output = {c[0, 0].item():,.1f}   all finite: {bool(torch.isfinite(c).all())}")
```

**Output:**

```text
torch 2.14.1+cu130 | cuda available: True
device: NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU | capability (12, 0) | bf16 supported: True

dtype                  bits          max  tiny (min normal)        eps  resolution
torch.float32            32   3.4028e+38         1.1755e-38   1.19e-07       1e-06
torch.float16            16        65504         6.1035e-05   0.000977       1e-03
torch.bfloat16           16   3.3895e+38         1.1755e-38    0.00781       1e-02
torch.float8_e5m2         8        57344         6.1035e-05       0.25       1e+00
torch.float8_e4m3fn       8          448           0.015625      0.125       1e+00

100,000 random values, mismatches between my rounding function and torch's cast:
  bf16    0
  fp16    0
  e5m2    0
  e4m3fn  0

1024x1024 matmul on cuda, entries ~ N(0,1), relative error ||C - C64|| / ||C64||
  fp32: 3.359e-07
  bf16: 2.881e-03
  fp16: 3.598e-04

same matmul, but every entry is 20 (so every output is 20*20*4096 = 1,638,400):
  fp32: first output = 1,638,400.0   all finite: True
  bf16: first output = 1,638,400.0   all finite: True
  fp16: first output = inf   all finite: False
```

`torch.finfo` agrees with the table in Section 3 to every digit shown. Zero disagreements between the from-scratch function and PyTorch's casts in all four formats (PyTorch saturates E4M3 values above 448 to 448 instead of producing NaN, so the check uses saturation for that one; the FP8 paper, Section 2, describes saturating conversion as the recommended handling of overflow when scaling is used). The matrix multiply shows the precision order on a real GPU: relative error $3.4 \times 10^{-7}$ in FP32, $3.6 \times 10^{-4}$ in FP16 and $2.9 \times 10^{-3}$ in BF16, a factor of 8 between the two 16-bit formats just as the 3 extra mantissa bits predict. The last block is the sharpest result. With every entry equal to 20 the exact output is 1,638,400, far above 65,504: the GPU's FP16 matmul returns `inf`, while BF16 returns 1,638,400 exactly. The inputs were all representable in FP16. Only the output left the format's range.

---

## Going deeper

**Where the FP8 formats fit.** FP8 pushes the same trade further: E4M3 (4 exponent bits, 3 mantissa) for weights and activations, E5M2 for gradients, which need range more than precision (FP8 paper, Section 3). With E4M3 reclaiming bit patterns that IEEE would spend on infinities and NaNs, the maximum is 448 instead of 240 (Section 3.1). The paper notes that the FP8 range is too narrow to cover all important values of some networks, so it describes per-tensor scale factors chosen so that the tensor's largest magnitude lands near the format's maximum, with overflow saturating and weight-update skipping on overflow judged a poor fit for FP8 because overflows are much more likely (Section 2). These are the same ideas as FP16 loss scaling, applied per tensor.

**Why BF16 does not make scaling disappear entirely.** BF16 removes the need for *loss scaling* because its range matches FP32. The BF16 paper's own wording is that the extended dynamic range "can now represent smaller gradient values without applying complicated loss scaling methods". It does not remove the absorption problem; it makes it worse by 8x. A BF16 weight of 1.0 absorbs any update below $2^{-8} = 0.0039$. That is why the BF16 paper's data flow (its Figure 1) still keeps an FP32 copy of the weights for the update step, and why Module 07 keeps FP32 master weights for BF16 training too.

**The checkpoint dtype is a training-time fact.** A model trained in BF16 can have activations or weights whose exponents lie outside FP16. A model trained in FP16 with loss scaling was, by construction, kept inside FP16's range during training, so loading it in BF16 loses precision but cannot overflow. This asymmetry is the reason the safe direction of conversion is BF16 to FP32, FP16 to FP32 and FP16 to BF16 (precision drops, range grows), never BF16 to FP16 without checking maxima.

**Subnormals and hardware.** The 5.96e-08 minimum of FP16 assumes subnormals are honoured. A computation path that flushes subnormals to zero (check the documentation of yours) would turn the range of tiny gradients $[6 \times 10^{-8}, 6 \times 10^{-5})$ into zeros; the BF16 paper's Table 1 lists N/A for BF16's minimum subnormal. When a result differs between devices by a tiny amount, subnormal handling and the order of additions (floating-point addition is not associative) are the usual suspects.

**What this lesson did not cover.** TF32, INT8 and 4-bit formats, and block-scaled formats are outside this lesson. Quantisation, which stores weights in INT8 or INT4 with scale factors, is Track 04's subject, and Module 07 is where the three formats here get combined into a training recipe.

---

## Hands-on lab: bits, integers, error bounds and bias

**Goal.** By the end you will have decoded a float by hand and with code, found the integers each format cannot store, measured the relative rounding error across the whole range of FP16 and BF16, and seen the bias of truncation as a number. All four steps are standard-library Python (Run button).

### Step 1: decode by hand, then check

A 16-bit value has the bits `0 10001 1010000000` (sign, exponent, mantissa). What is it? Then take `float32(pi)` (`0x40490FDB`) and squeeze it into BF16.

```python
import struct

# Step 1: decode by hand, then check. The FP16 pattern 0 10001 1010000000 and float32(pi) squeezed into BF16.
sign, exp, man = 0, 0b10001, 0b1010000000
value = (-1) ** sign * (1 + man / 2 ** 10) * 2.0 ** (exp - 15)
print(f"0 10001 1010000000 -> (1 + {man}/1024) * 2^({exp} - 15) = {value}")
word = (sign << 15) | (exp << 10) | man
print(f"as a 16-bit word: 0x{word:04X}; struct reads it as {struct.unpack('>e', struct.pack('>H', word))[0]}")

u = struct.unpack(">I", struct.pack(">f", 3.141592653589793))[0]
kept, dropped = u >> 16, u & 0xFFFF
print(f"\nfloat32(pi) = 0x{u:08X}: BF16 keeps 0x{kept:04X}, drops 0x{dropped:04X} = {dropped} of 65536")
rounded = kept + (1 if dropped > 0x8000 or (dropped == 0x8000 and kept & 1) else 0)
bf = struct.unpack(">f", struct.pack(">I", rounded << 16))[0]
print(f"{dropped} < 32768, so round down: 0x{rounded:04X} = {bf}; error {3.141592653589793 - bf:.6f}, relative {abs(3.141592653589793 - bf) / 3.141592653589793:.2e}")
```

**Output:**

```text
0 10001 1010000000 -> (1 + 640/1024) * 2^(17 - 15) = 6.5
as a 16-bit word: 0x4680; struct reads it as 6.5

float32(pi) = 0x40490FDB: BF16 keeps 0x4049, drops 0x0FDB = 4059 of 65536
4059 < 32768, so round down: 0x4049 = 3.140625; error 0.000968, relative 3.08e-04
```

The exponent field is 17, so the power is $2^{2}$; the mantissa gives 1.625; the value is 6.5 and the 16-bit word is `0x4680`. For $\pi$, BF16 keeps `0x4049`, drops `0x0FDB` (4,059, well under half of 65,536), so it rounds down to 3.140625 with a relative error of $3.1 \times 10^{-4}$, far inside the bound of $2^{-8} = 3.9 \times 10^{-3}$.

### Step 2: the integers a format cannot store

```python
import math

def quantize(x, ebits, mbits):
    bias = 2 ** (ebits - 1) - 1
    e = max(math.frexp(abs(x))[1] - 1, 1 - bias)
    quantum = 2.0 ** (e - mbits)
    return round(abs(x) / quantum) * quantum

# Step 2: the first integer that a format cannot store, found by search, and the pattern behind it.
for name, (e, m) in {"fp16": (5, 10), "bf16": (8, 7), "e5m2": (5, 2), "e4m3": (4, 3)}.items():
    n = 1
    while quantize(n, e, m) == n:
        n += 1
    print(f"{name}: first integer that is not stored exactly = {n:,} = 2^{m + 1} + 1   (mantissa bits m = {m})")
# FP32 would need a 16-million-step search, so test just the two integers around 2^24
print(f"fp32: 2^24 = 16,777,216 is stored as {int(quantize(16_777_216, 8, 23)):,}, 2^24 + 1 = 16,777,217 is stored as {int(quantize(16_777_217, 8, 23)):,}")

missing = [n for n in range(1, 4097) if quantize(n, 5, 10) != n]
print(f"\nFP16 integers below 4,097 that are not exact: {len(missing)}, first {missing[:4]}, last {missing[-3:]}")
print("all of them odd:", all(n % 2 for n in missing), "| all between 2,049 and 4,095:", min(missing) == 2049 and max(missing) == 4095)
print("2048, 2049, 2050, 2051 are stored as", [int(quantize(n, 5, 10)) for n in (2048, 2049, 2050, 2051)], "(ties go to the even neighbour)")
```

**Output:**

```text
fp16: first integer that is not stored exactly = 2,049 = 2^11 + 1   (mantissa bits m = 10)
bf16: first integer that is not stored exactly = 257 = 2^8 + 1   (mantissa bits m = 7)
e5m2: first integer that is not stored exactly = 9 = 2^3 + 1   (mantissa bits m = 2)
e4m3: first integer that is not stored exactly = 17 = 2^4 + 1   (mantissa bits m = 3)
fp32: 2^24 = 16,777,216 is stored as 16,777,216, 2^24 + 1 = 16,777,217 is stored as 16,777,216

FP16 integers below 4,097 that are not exact: 1024, first [2049, 2051, 2053, 2055], last [4091, 4093, 4095]
all of them odd: True | all between 2,049 and 4,095: True
2048, 2049, 2050, 2051 are stored as [2048, 2048, 2050, 2052] (ties go to the even neighbour)
```

The first missing integer is always $2^{m+1} + 1$, where $m$ is the number of mantissa bits. With $m$ stored bits plus the hidden one, a format has $m + 1$ bits of integer precision, so the step reaches 2 at $2^{m+1}$. In FP16 that means the 1,024 odd integers between 2,049 and 4,095 are all missing.

### Change one thing and predict

Replace `(5, 10)` by `(8, 7)` in the last block of `lab2.py` to count BF16 integers below 4,097 that are not stored exactly. **Before you run it**, predict the count. Hint: how many integers in each interval $[2^k, 2^{k+1})$ is BF16 able to store, once $k \ge 8$?

<details>
<summary>Answer</summary>

Every interval has exactly $2^7 = 128$ stored values, so from 256 on only 128 of the integers in each interval are exact: 128 of 256, 128 of 512, 128 of 1,024 and 128 of 2,048. The missing integers are $128 + 384 + 896 + 1920 = 3328$. Running the check:

```python
import math

def quantize(x, ebits, mbits):
    bias = 2 ** (ebits - 1) - 1
    e = max(math.frexp(abs(x))[1] - 1, 1 - bias)
    quantum = 2.0 ** (e - mbits)
    return round(abs(x) / quantum) * quantum

missing = [n for n in range(1, 4097) if quantize(n, 8, 7) != n]
print("BF16 integers below 4,097 that are not exact:", len(missing), "| first", missing[:3])
for lo in (256, 512, 1024, 2048):
    exact = sum(quantize(n, 8, 7) == n for n in range(lo, 2 * lo))
    print(f"  [{lo}, {2 * lo}): {exact} of {lo} integers are exact")
```

```text
BF16 integers below 4,097 that are not exact: 3328 | first [257, 259, 261]
  [256, 512): 128 of 256 integers are exact
  [512, 1024): 128 of 512 integers are exact
  [1024, 2048): 128 of 1024 integers are exact
  [2048, 4096): 128 of 2048 integers are exact
```

The count of 3,328 matches. The lesson: count of representable values per interval is constant, so the *fraction* of integers that is representable halves every time the magnitude doubles.
</details>

### Step 3: the relative error is bounded, the absolute error is not

```python
import math
import random

def quantize(x, ebits, mbits):
    bias = 2 ** (ebits - 1) - 1
    e = max(math.frexp(abs(x))[1] - 1, 1 - bias)
    quantum = 2.0 ** (e - mbits)
    return round(abs(x) / quantum) * quantum

# Step 3: relative rounding error per binade. Within a binade the spacing is fixed, so the relative error
# is largest at the bottom of the binade and never above 2^-(m+1).
random.seed(2)
print("worst relative error seen in 20,000 random values per power-of-two interval, against the bound 2^-(m+1)")
print(f"{'interval':>14} {'fp16':>10} {'bf16':>10}")
for k in (-24, -20, -16, -15, -14, -10, -5, 0, 5, 10, 15):
    cells = []
    for e, m, emax in ((5, 10, 15), (8, 7, 127)):
        if k > emax:
            cells.append("-")
            continue
        worst = max(abs(quantize(x, e, m) - x) / x for x in (2.0 ** k * random.uniform(1, 2) for _ in range(20_000)))
        cells.append(f"{worst:.2e}")
    print(f"{'[2^' + str(k) + ', 2^' + str(k + 1) + ')':>14} " + " ".join(f"{c:>10}" for c in cells))
print(f"{'bound':>14} {2.0 ** -11:>10.2e} {2.0 ** -8:>10.2e}")
```

**Output:**

```text
worst relative error seen in 20,000 random values per power-of-two interval, against the bound 2^-(m+1)
      interval       fp16       bf16
[2^-24, 2^-23)   3.33e-01   3.87e-03
[2^-20, 2^-19)   3.03e-02   3.85e-03
[2^-16, 2^-15)   1.94e-03   3.87e-03
[2^-15, 2^-14)   9.73e-04   3.85e-03
[2^-14, 2^-13)   4.82e-04   3.84e-03
 [2^-10, 2^-9)   4.87e-04   3.84e-03
  [2^-5, 2^-4)   4.87e-04   3.88e-03
    [2^0, 2^1)   4.87e-04   3.87e-03
    [2^5, 2^6)   4.84e-04   3.87e-03
  [2^10, 2^11)   4.77e-04   3.86e-03
  [2^15, 2^16)   4.86e-04   3.88e-03
         bound   4.88e-04   3.91e-03
```

Across 11 powers of two the worst relative error stays under the bound $2^{-(m+1)}$ in the normal range: about $4.9 \times 10^{-4}$ for FP16 and $3.9 \times 10^{-3}$ for BF16, whether the values are around $10^{-4}$ or $10^{4}$. Below $2^{-14}$ the FP16 numbers are subnormal, the step stops shrinking, and the relative error climbs: 0.03 at $2^{-20}$ and 0.33 at $2^{-24}$. BF16 does not have this problem until about $10^{-38}$.

### Step 4: truncation has a bias, rounding does not

```python
import random
import struct

# Step 4: truncating to BF16 versus rounding to nearest even, on 200,000 numbers in [1, 2).
def bf16(x, mode):
    u = struct.unpack(">I", struct.pack(">f", x))[0]
    if mode == "nearest":
        u += 0x7FFF + ((u >> 16) & 1)
    return struct.unpack(">f", struct.pack(">I", (u >> 16) << 16))[0]

random.seed(0)
data = [struct.unpack(">f", struct.pack(">f", random.uniform(1.0, 2.0)))[0] for _ in range(200_000)]
for mode in ("nearest", "truncate"):
    err = [bf16(x, mode) - x for x in data]
    print(f"{mode:<9} mean error {sum(err) / len(err):+.6f}   mean |error| {sum(map(abs, err)) / len(err):.6f}   max |error| {max(map(abs, err)):.6f}")
print("one BF16 step in [1, 2) is", 2 ** -7)

# a sum of many values: bias adds up, noise does not
errs = {m: 0.0 for m in ("nearest", "truncate")}
for x in data:
    for m in errs:
        errs[m] += bf16(x, m) - x
print(f"\nsum of the 200,000 rounding errors: nearest {errs['nearest']:+.2f}, truncate {errs['truncate']:+.2f} (exact sum of the data = {sum(data):,.1f})")
```

**Output:**

```text
nearest   mean error +0.000001   mean |error| 0.001953   max |error| 0.003906
truncate  mean error -0.003909   mean |error| 0.003909   max |error| 0.007812
one BF16 step in [1, 2) is 0.0078125

sum of the 200,000 rounding errors: nearest +0.28, truncate -781.75 (exact sum of the data = 299,910.3)
```

Truncation's mean error is $-0.0039$, which is half of the BF16 step (0.0078) in this interval: every value is pushed towards zero by half a step on average. Rounding to nearest even has mean error $+10^{-6}$. Add up 200,000 conversions and the truncated total is off by $-781.75$ while the rounded total is off by $+0.28$, in a sum of about 299,910. The maximum error of truncation is a whole step, twice that of rounding.

### Stretch

Write `float_explorer.py`: for each of FP16 and BF16, enumerate all 65,536 bit patterns and classify each as zero, subnormal, normal, infinity or NaN. Before running it, derive each count from the layout: the zeros are 2, the infinities 2, and the NaNs and the subnormals are each $2(2^m - 1)$. Then histogram the finite positive values by binade and confirm every normal binade has exactly $2^m$ values. No solution is given.

### What you should have noticed

The three failures in the diagram are the same mechanism viewed at different places on the number line: a step size (set by the mantissa and the exponent) larger than the thing you are trying to store or add. Overflow is "the step is infinite beyond the last exponent", underflow is "the smallest step is bigger than the value", absorption is "the step is bigger than the addend". The lab turned each of them into a number you can compute before running anything.

---

## 7. Operational Validation Checkpoints

<details>
<summary><b>Scenario 1: A custom loss sums 65,536 per-token losses in BF16 and the total stops growing near 256. What happened and how do you confirm it?</b></summary>

**Analysis:** Absorption, not overflow: BF16's range is fine. Once the running sum reaches 256 the step between BF16 numbers is 2, so adding a per-token loss near 0.5 to 1.0 rounds back to 256 at every later step (Program 3 stalls a sum of 1.0s at exactly 256). **Check to run:** accumulate the same losses with `loss.sum(dtype=torch.float32)` (or cast to float32 first) and compare; the FP32 total keeps growing. Fix: do reductions in FP32 and cast the final value back if needed.
</details>

<details>
<summary><b>Scenario 2: A model trained and validated in BF16 produces NaN logits when loaded with <code>torch_dtype=torch.float16</code> on an older GPU. What do you suspect first and how do you test it?</b></summary>

**Analysis:** Some intermediate value is above 65,504 and became `inf`, then NaN through `inf - inf`, `0 * inf` or `inf / inf`. The model was never constrained to FP16's range during training. This is a constructed failure pattern, not a report about a named model, but the mechanism was reproduced in Program 4 (71,200 is finite in BF16 and `inf` in FP16) and in the GPU matmul (1,638,400 is finite in BF16 and `inf` in FP16). **Check to run:** register forward hooks that record `x.abs().max()` per layer on a BF16 run and compare each with 65,504; any layer above it is a layer FP16 cannot hold. Fixes: run in BF16 or FP32, or keep the offending operations (often a specific projection, a norm, or softmax) in FP32.
</details>

<details>
<summary><b>Scenario 3: Quality of a model converted from FP32 to BF16 by a custom script is slightly worse than the reference conversion, with no errors. How would you find out whether the script truncates?</b></summary>

**Analysis:** A script that shifts the FP32 word right by 16 bits truncates; the reference rounds to nearest even. Truncation shrinks every weight by half a step on average (Lab Step 4: a mean error of $-0.0039$ in $[1, 2)$ against $+10^{-6}$ for rounding). **Check to run:** convert a few million values with the script and with `tensor.to(torch.bfloat16)`, then compare the mean of `converted - original` and the count of values that differ. A mean error of about half a step, or differing values on the order of half of all inputs, shows truncation. The BF16 paper's Table 5 shows truncation costing about 0.02% in log loss on its two recommendation models: small, but a systematic bias you do not need to pay.
</details>

---

## Key takeaways

- **Which field of a float sets its range and which sets its precision?** The exponent sets the range (FP16: up to 65,504; FP32 and BF16: up to $3.4 \times 10^{38}$) and the mantissa sets the precision (FP16 about 3 digits, BF16 about 2, FP32 about 7).
- **How is BF16 related to FP32?** BF16 is the top 16 bits of an FP32 word (sign, the same 8 exponent bits, 7 mantissa bits), so it has FP32's range and converts with one shift and a rounding add.
- **What is machine epsilon and why is `1 + eps/2 == 1`?** It is the step just above 1.0, $2^{-m}$; half of it is a tie between 1.0 and the next value, and ties go to the even neighbour, which is 1.0.
- **Why does a running sum of 1.0s stop at 2,048 in FP16 and 256 in BF16?** At those values the step between neighbours reaches 2, so adding 1 is a tie that rounds back to the even neighbour, forever.
- **When does FP16 turn an ordinary value into `inf`?** Whenever a result passes 65,504, for example `exp(z)` for any $z$ above 11.09 or a dot product of 1,638,400; then `inf - inf` or `inf / inf` gives NaN with no exception.
- **Why do hardware matrix units accumulate in 32 bits?** In a 4,096-term dot product, 16-bit accumulation was about 24 times less accurate than 32-bit accumulation of the same 16-bit inputs, in both FP16 and BF16.
- **Why round to nearest even instead of truncating?** Truncation shrinks values by half a step on average (mean error $-0.0039$ over 200,000 values, a $-782$ drift in their sum) while rounding has mean error near zero.
- **How do you see a checkpoint's format without downloading it?** Read `torch_dtype` in `config.json` and the dtypes in the first bytes of a `.safetensors` file; `total_size` divided by bytes per number gives the parameter count.

## Glossary: terms in one line

- **mantissa (significand)**: the stored digits after the binary point; with the hidden leading 1 they set precision.
- **exponent bias**: the offset added to the true power of two so the stored exponent is unsigned (127 for FP32 and BF16, 15 for FP16).
- **binade**: the interval $[2^k, 2^{k+1})$; every format holds the same count of values in each of its normal binades.
- **machine epsilon**: the step between 1.0 and the next float, $2^{-m}$.
- **subnormal**: a number below the smallest normal value, stored without the hidden 1 so underflow is gradual.
- **overflow**: a result above the largest finite value, which becomes infinity.
- **absorption**: adding a number smaller than half the local step, which leaves the sum unchanged.
- **round to nearest even**: rounding to the closest representable value, with exact ties going to the neighbour whose last bit is 0.
- **Kahan summation**: adding numbers while carrying the rounding error of each addition into the next one.
- **wide accumulator**: keeping a running sum in a wider format (FP32) than the inputs (FP16 or BF16).

---

## Further Reading & Sources

All of these were opened on 2026-12-24 for this lesson.

- [A Study of BFLOAT16 for Deep Learning Training (Kalamkar et al., 2019)](https://arxiv.org/abs/1905.12322): defines BF16, Table 1 compares it with FP32 and FP16, Figure 1 is the mixed-precision data flow, Table 5 compares rounding with truncation.
- [Mixed Precision Training (Micikevicius et al., ICLR 2018)](https://arxiv.org/abs/1710.03740): Section 3.1 (FP32 master copy, the 2^-24 and 2048x conditions), Section 3.2 (loss scaling, Figure 3), Section 3.3 (accumulate in FP32), Table 2 (SSD).
- [FP8 Formats for Deep Learning (Micikevicius et al., 2022)](https://arxiv.org/abs/2209.05433): Table 1 (E4M3 and E5M2), Section 2 (scaling and saturation), Section 3.1 (E4M3 special values).
- [NVIDIA A100 Tensor Core GPU data sheet (Jun 2021)](https://www.nvidia.com/content/dam/en-zz/Solutions/Data-Center/a100/pdf/nvidia-a100-datasheet-us-nvidia-1758950-r4-web.pdf): BFLOAT16 and FP16 Tensor Core peak figures side by side.
- [Python `struct`: format characters `f` and `e`](https://docs.python.org/3/library/struct.html): the IEEE binary32 and binary16 packers used in Programs 1 and 2.
- [`torch.finfo`](https://docs.pytorch.org/docs/stable/type_info.html): the machine-limit attributes printed in the cross-check.
- The `config.json` files and `.safetensors` headers of `mistralai/Mistral-7B-v0.1`, `tiiuae/falcon-7b`, `EleutherAI/pythia-160m`, `facebook/opt-125m` and `openai-community/gpt2` on the Hugging Face Hub, read on 2026-12-24.

## Next

[Module 07: Mixed Precision Training](../07-mixed-precision-training/README.md)
