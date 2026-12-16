# Module 01: NumPy Arrays: ndarray, Shapes, Dtypes, and Contiguous Memory

> **Prerequisites:** [Module 00: Jupyter, uv, Virtual Environments, and Reproducible Setups](../00-jupyter-uv-and-reproducible-data-environments/README.md) and the [Track 00 Overview](../README.md).  
> **Estimated Time:** 60–75 minutes with the lab and the programs  
> **Target Audience:** ML engineers, data scientists and backend engineers moving into numerical Python

> [!TIP]
> **The Golden Rule of `ndarray` Memory and Views:** An `ndarray` is two small things kept apart: a **buffer of bytes**, and a **header** (`dtype`, `shape`, `strides`) that says how to read it. A slice, a transpose or a `reshape` usually changes only the header, so treat each of them as a pointer into the same live memory until `np.shares_memory()` or `.copy()` says otherwise. Before narrowing a dtype, check that every value fits.

---

## Why This Matters

On 4 June 1996 the first Ariane 5 rocket veered off course about 40 seconds after the flight sequence began and broke up. The inquiry board's report traced it to one line of software: a **64-bit floating-point** number, a measure of horizontal velocity, was converted to a **16-bit signed integer**. The value was too large for 16 bits (the largest a signed 16-bit integer holds is 32,767), the conversion raised an operand error, and the guidance computer shut itself down. The report says that it "was not analysed or fully understood which values this particular variable might assume" once the software ran after lift-off ([sources at the end](#further-reading-and-sources)). Nothing was wrong with the arithmetic. A number met a container that was too small for it.

Every array you will meet in machine learning has the same two properties that bit that rocket: **a fixed size for each number**, and **a layout in memory** you do not see. Pixel values, feature matrices, embeddings and mini-batches all live in them. By the end of this module you will have:

1. worked out by hand where each element of a 3 × 4 array sits in memory, and then watched NumPy agree;
2. seen why a million numbers take **30.95 MB** in a Python list and **3.81 MB** as `float32`;
3. found the exact edges of `uint8`, `int16`, `float16` and `float32` and shown what happens on a real photograph and on real patient data when you cross them;
4. learned to tell a **view** from a **copy**, which is the difference between a fast pipeline and a silently corrupted one.

---

## 1. Build It Up: From Twelve Numbers to an `ndarray`

### 1.1 By Hand: Where Does Each Number Live?

Memory is one long row of bytes, numbered from 0. Store the twelve numbers 0, 1, 2, …, 11 as **4-byte integers** (`int32`) in that row, one after another. Each number takes four bytes, so number *k* starts at byte 4*k*.

To treat the twelve numbers as a table with **3 rows and 4 columns**, you do not move anything. You only agree how to count: going one column right means stepping 4 bytes, and going one row down means stepping 4 × 4 = 16 bytes. Those two step sizes are the array's **strides**: `(16, 4)`.

The address of the element at row *i*, column *j* is then one line of arithmetic:

$$\text{byte offset}(i, j) = i \cdot 16 + j \cdot 4$$

| Element | Offset | Value stored there |
| :--- | ---: | ---: |
| (0, 0) | 0 | 0 |
| (0, 1) | 4 | 1 |
| (1, 0) | 16 | 4 |
| (1, 3) | 28 | 7 |

**Pause here.** On paper, find the byte offset of the element in the last row and last column, (2, 3), and say which number is stored there. Then say which element of the *transposed* array (shape 4 × 3) lives at that same offset.

<details><summary>Check your answer</summary>

(2, 3) is at 2 × 16 + 3 × 4 = **44**, and the value there is **11**. A transpose does not move bytes. It swaps the two strides, `(16, 4)` becomes `(4, 16)`, so the element at (*i*, *j*) of the transpose is the element at (*j*, *i*) of the original. The same byte 44 is therefore element (3, 2) of the transpose: 3 × 4 + 2 × 16 = 44.

</details>

![Twelve int32 numbers in one buffer, drawn three times with different cells picked out. A row of the 3 by 4 array is four neighbouring cells, bytes 16 to 31. A column is three cells 16 bytes apart, bytes 8, 24 and 40. The first row of the transpose is the same cells as column 0, bytes 0, 16 and 32, so a transpose copies nothing.](images/ndarray-memory-layout.svg)

*The same twelve numbers in the same buffer. A row is one block of bytes; a column is spread out by the row stride; a transposed row is a column of the original, found by changing the header, not by moving data.*

### 1.2 The Slow Way: A Python List, and What It Costs

Python's own container for numbers is a `list`. It does **not** put the numbers side by side. It stores a row of **pointers**, and each pointer leads to a separate little `float` object somewhere else on the heap. The numbers are scattered, and a loop that adds them has to follow a million pointers.

An `ndarray` is the other design: the numbers themselves, packed, every one exactly `itemsize` bytes, plus one small header for the whole array. The standard library already has the packed design in the `array` module, and `memoryview` can put a shape on it and report the strides. The program below is section 1.1 in code: it rebuilds the table of offsets from the strides alone, transposes by swapping two numbers, and writes through a slice to show that a view shares its buffer. It uses nothing outside the standard library, so the **Run** button works.

```python
"""An array is a buffer of bytes plus a shape and strides, built by hand with the standard library.

`array.array` packs numbers side by side the way ndarray does. `memoryview.cast` puts a shape on it and reports the strides, so the same two ideas
(a flat buffer, a header that says how to walk it) can be run without NumPy. Standard library only, so it runs in the page.
"""
from array import array
from struct import unpack_from

# 1. Twelve int32 numbers in one buffer, seen as 3 rows of 4.
flat = array("i", range(12))                      # 'i' is a 4-byte signed integer
grid = memoryview(flat).cast("B").cast("i", shape=[3, 4])
print("itemsize", grid.itemsize, "bytes; shape", grid.shape, "; strides", grid.strides)


def byte_offset(index, strides):
    """The whole of the address arithmetic: add up index * stride for each axis."""
    return sum(i * s for i, s in zip(index, strides))


raw = flat.tobytes()
for index in [(0, 0), (0, 1), (1, 0), (2, 3)]:
    at = byte_offset(index, grid.strides)
    print(f"  element {index}: byte {at:2d} -> {unpack_from('i', raw, at)[0]:2d}   (memoryview says {grid[index]})")

# 2. A transpose is the same buffer with the two numbers of the header swapped. Nothing is copied.
shape_t, strides_t = (4, 3), (grid.strides[1], grid.strides[0])
print("transposed: shape", shape_t, "strides", strides_t)
for index in [(0, 1), (3, 2)]:
    at = byte_offset(index, strides_t)
    print(f"  element {index} of the transpose: byte {at:2d} -> {unpack_from('i', raw, at)[0]:2d}")

# 3. Slices of a memoryview are views: write through one and the buffer changes.
view = memoryview(flat)[4:8]
view[0] = 99
print("flat[4] after writing through the view:", flat[4])

# 4. The packed buffer: every number takes exactly itemsize bytes, so a million of them take a million times that.
n = 1_000_000
for code, name in [("d", "float64"), ("f", "float32"), ("h", "int16")]:
    packed = array(code, bytes(array(code).itemsize * n))
    print(f"{n:,} numbers as {name}: {packed.itemsize} bytes each, {packed.itemsize * len(packed) / 1024**2:5.2f} MB")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
itemsize 4 bytes; shape (3, 4) ; strides (16, 4)
  element (0, 0): byte  0 ->  0   (memoryview says 0)
  element (0, 1): byte  4 ->  1   (memoryview says 1)
  element (1, 0): byte 16 ->  4   (memoryview says 4)
  element (2, 3): byte 44 -> 11   (memoryview says 11)
transposed: shape (4, 3) strides (4, 16)
  element (0, 1) of the transpose: byte 16 ->  4
  element (3, 2) of the transpose: byte 44 -> 11
flat[4] after writing through the view: 99
1,000,000 numbers as float64: 8 bytes each,  7.63 MB
1,000,000 numbers as float32: 4 bytes each,  3.81 MB
1,000,000 numbers as int16: 2 bytes each,  1.91 MB
```

What to notice:

- **The offsets are the table of section 1.1.** The strides `(16, 4)` are enough to find any element, and the formula gave the same answers as the buffer itself.
- **The transpose cost two assignments**, not twelve copies, and byte 44 is element (3, 2) of it, as in the pause above.
- **Writing through the slice changed `flat[4]`.** A view is the same memory.

The cost of the other design, measured with NumPy (workflow 2 below has the program) for one million numbers:

![Horizontal bars of the memory for one million numbers: a list of Python floats 30.95 MB, float64 7.63 MB, float32 3.81 MB, float16 1.91 MB.](images/ndarray-bytes-per-number.svg)

*A list pays for a pointer and a float object for every number. The array pays only for the numbers, so the dtype is the whole story: half the bytes per number is half the memory.*

### 1.3 Try It: Which Bytes Does an Operation Read?

Pick a shape, a number size and a memory order, then choose an operation: the whole array, the transpose, a row, a column, every other column, `a[[0, 2]]` or `a.T.ravel()`. The left picture is the array as you index it; the right picture is the buffer, **one 64-byte cache line to a row**. Highlighted cells are the ones the operation reads. The readout counts **cache-line fetches** in reading order, assuming the processor holds one line at a time.

<!-- play: strides-lab -->

Things to try, with the 16 × 16 shape and 4-byte numbers:

- **A row against a column.** In C order a row is one cache line and uses all of it; a column touches sixteen lines and uses a sixteenth of each. This is the gap measured in section 5.
- **Flip the memory order to F.** Now the column is the cheap one. Nothing about the array changed except which way it is laid out.
- **Transpose, in C order.** It reports a *view* with strides swapped, and *not* C-contiguous. In F order the same transpose is C-contiguous.
- **`a.T.ravel()`.** In C order it must **copy**, because the flattened transpose is not one block in memory; in F order it is a view. This is the hidden copy that turns up inside hot loops. The readout shows what it would cost to avoid it: reading the transpose in order fetches a new cache line for every one of the 256 numbers.
- **`a[[0, 2]]`.** Integer-array indexing is always a copy, however the memory is arranged.

### 1.4 One Change at a Time: Views and Copies

Every operation you do on an array either rewrites the header (a **view**, cost O(1), shares memory) or allocates a new buffer (a **copy**, cost O(N)). The difference decides whether a write reaches the original, and whether a hot loop allocates.

The program below does each operation on the 3 × 4 array of section 1.1 and asks NumPy which ones share memory with it. (It needs NumPy, which the page does not run yet, so the output is shown as captured.)

```python
import numpy as np

base = np.arange(12, dtype=np.int32).reshape(3, 4)
every_other = base[:, ::2]      # every other column: a view
transposed = base.T             # swapped strides: a view
flat_view = base.ravel()        # C-contiguous, so a view
flat_copy = transposed.ravel()  # not C-contiguous, so ravel has to copy
fancy_copy = base[[0, 2], :]    # integer-array indexing: always a copy
masked = base[base > 5]         # boolean mask: always a copy

print(f"base        shape={base.shape} strides={base.strides} C={base.flags.c_contiguous} F={base.flags.f_contiguous}")
print(f"transposed  shape={transposed.shape} strides={transposed.strides} C={transposed.flags.c_contiguous} F={transposed.flags.f_contiguous}")
print(f"every_other shape={every_other.shape} strides={every_other.strides} C={every_other.flags.c_contiguous}")
for name, other in [("transposed", transposed), ("every_other", every_other), ("base.ravel()", flat_view), ("base.T.ravel()", flat_copy),
                    ("base[[0, 2], :]", fancy_copy), ("base[base > 5]", masked)]:
    print(f"{name:16s} shares memory with base: {np.shares_memory(base, other)}")

# a write through a view is a write to the base
every_other[0, 0] = 999
print("base[0, 0] after every_other[0, 0] = 999:", base[0, 0])

# a read-only flag is inherited by views made afterwards, and stops the write above
base.flags.writeable = False
guard = base[1:]
print("view of a read-only array is writeable:", guard.flags.writeable)
try:
    guard[0, 0] = -1
except ValueError as err:
    print("write refused:", err)
```

**Observed output (Python 3.13.14, NumPy 2.5.5):**

```text
base        shape=(3, 4) strides=(16, 4) C=True F=False
transposed  shape=(4, 3) strides=(4, 16) C=False F=True
every_other shape=(3, 2) strides=(16, 8) C=False
transposed       shares memory with base: True
every_other      shares memory with base: True
base.ravel()     shares memory with base: True
base.T.ravel()   shares memory with base: False
base[[0, 2], :]  shares memory with base: False
base[base > 5]   shares memory with base: False
base[0, 0] after every_other[0, 0] = 999: 999
view of a read-only array is writeable: False
write refused: assignment destination is read-only
```

What to notice:

- **Slices and transposes are views.** `every_other` has strides `(16, 8)`: the column stride doubled, so it skips every other column without moving a byte.
- **`base.T.ravel()` is a copy, `base.ravel()` is not.** `ravel` returns a view when it can and copies when it must; `flatten` always copies. Which one you got is a property of the strides, so it can change when someone reorders an axis upstream.
- **Fancy and boolean indexing always copy.**
- **A write through a view is a write to the base** (`999` appears in `base[0, 0]`), and **a read-only flag is inherited** by views made afterwards. Setting `flags.writeable = False` on a shared array is the cheapest protection there is.

### 1.5 The Numbers: A Fixed Size for Every Value

A dtype fixes how many bytes each number gets and how they are read, so it fixes what can be stored. The next program walks four of the edges with `struct`, which packs a Python number into exactly the bytes C would use. It is standard library only, so it runs in the page.

```python
"""Where a number stops fitting: four limits of fixed-size types, run with the standard library.

`struct` packs a Python number into 1, 2 or 4 bytes exactly as C would, so the edges of uint8, int16, float16 and float32 can be walked without NumPy.
Standard library only, so it runs in the page.
"""
import struct


def uint8_add(a, b):
    """Unsigned 8-bit addition as the hardware does it: keep the low 8 bits."""
    return (a + b) & 0xFF


def uint8_sub(a, b):
    return (a - b) & 0xFF


print("uint8   250 + 10 =", uint8_add(250, 10), "  10 - 20 =", uint8_sub(10, 20))

# int16: the type of the conversion that failed on the Ariane 5 (a 64-bit float forced into a 16-bit signed integer).
for value in (32767.0, 32768.0, 40000.0):
    try:
        packed = struct.pack("<h", int(value))
        print(f"int16   {value:>8.0f} fits       -> {struct.unpack('<h', packed)[0]}")
    except struct.error as err:
        print(f"int16   {value:>8.0f} rejected   -> {err}")

# float16: the largest finite value is 65504, and the gap between neighbours grows with the size of the number.
for value in (65504.0, 65519.0, 65520.0):
    try:
        back = struct.unpack("<e", struct.pack("<e", value))[0]
        print(f"float16 {value:>8.0f} stored as {back:.0f}")
    except OverflowError as err:
        print(f"float16 {value:>8.0f} rejected   -> {err}")
for value in (2048.0, 2049.0, 2050.0, 40000.0, 40015.0):
    print(f"float16 {value:>8.0f} stored as {struct.unpack('<e', struct.pack('<e', value))[0]:.0f}")

# float32: every integer up to 2**24 is exact; after that odd numbers disappear.
for value in (16_777_216, 16_777_217, 16_777_218, 95_000_001):
    stored = struct.unpack("<f", struct.pack("<f", float(value)))[0]
    print(f"float32 {value:>10,} stored as {stored:,.0f}   {'exact' if stored == value else 'changed'}")
```

**Observed output (Python 3.13.14; the Run button in the page prints the same text):**

```text
uint8   250 + 10 = 4   10 - 20 = 246
int16      32767 fits       -> 32767
int16      32768 rejected   -> 'h' format requires -32768 <= number <= 32767
int16      40000 rejected   -> 'h' format requires -32768 <= number <= 32767
float16    65504 stored as 65504
float16    65519 stored as 65504
float16    65520 rejected   -> float too large to pack with e format
float16     2048 stored as 2048
float16     2049 stored as 2048
float16     2050 stored as 2050
float16    40000 stored as 40000
float16    40015 stored as 40000
float32 16,777,216 stored as 16,777,216   exact
float32 16,777,217 stored as 16,777,216   changed
float32 16,777,218 stored as 16,777,218   exact
float32 95,000,001 stored as 95,000,000   changed
```

What to notice:

- **`uint8` wraps.** 250 + 10 is 4, and 10 − 20 is 246. There is no error.
- **`int16` refuses 32,768 or more** in `struct`. This is the container the Ariane's velocity did not fit. (NumPy is quieter: it wraps. Workflow 3 shows `40000.0` becoming `-25536`.)
- **`float16` stops at 65,504**, and the numbers near the top are coarse: 65,519 is stored as 65,504, and 65,520 is rejected. At 40,000 the gap between neighbours is 32, so 40,015 and 40,000 are the same number.
- **`float32` is exact for integers up to 16,777,216 (2²⁴)**, then loses the odd ones: 16,777,217 is stored as 16,777,216.

![On log scales, the gap between neighbouring representable numbers for float16 and float32. float16 ends at 65,504 where the gap is 32; float32 reaches a gap of 2 at 16,777,216, which is 2 to the 24th power.](images/float-spacing.svg)

*The gap to the next number grows with the number. Below the dashed line (gap of 1) every integer can be stored; above it, some cannot.*

---

## 2. Systematic Reference and Comparison Grids

### Numeric `dtype` Specifications and ML Precision Traps

| `dtype` | `itemsize` | Range / precision | Typical ML use | Silent failure |
| :--- | :--- | :--- | :--- | :--- |
| **`bool`** | 1 B | `True` / `False` | masks, missingness flags | takes a whole byte per value, not a bit |
| **`uint8`** | 1 B | integers 0 to 255 | image pixels, compact codes | array arithmetic wraps modulo 256 (250 + 10 → 4) |
| **`int16`** | 2 B | −32,768 to 32,767 | audio samples, small counters | 32,768 and above does not fit (the Ariane 5 type) |
| **`int32`** | 4 B | about ±2.1 × 10⁹ | token ids, indices | overflow on nanosecond timestamps and large ids |
| **`int64`** | 8 B | about ±9.2 × 10¹⁸ | NumPy's default integer, ids, labels | twice the memory of `int32` |
| **`float16`** | 2 B | largest finite 65,504; about 3 decimal digits | compact GPU weights, mixed precision | 65,520 and above becomes `inf`; the gap at 40,000 is 32 |
| **`float32`** | 4 B | exact integers to 2²⁴ = 16,777,216; about 7 digits | the usual deep-learning and tabular precision | ids and running sums above 2²⁴ lose the unit digit |
| **`float64`** | 8 B | exact integers to 2⁵³; about 15–17 digits | NumPy's default float, linear algebra, loss accumulators | twice the memory and half the SIMD lanes of `float32` |

### View vs. Copy Reference

| Operation | Result | Shares memory? | Cost |
| :--- | :--- | :--- | :--- |
| Basic slice (`a[1:4]`, `a[:, ::2]`) | view | yes | O(1), header only |
| Transpose (`a.T`, `a.swapaxes(0, 1)`) | view | yes | O(1), strides swapped |
| `a.reshape(shape)` when the strides allow it | view | yes | O(1) |
| `a.T.reshape(-1)` in a C-ordered array | copy | no | O(N), allocates silently |
| `a.ravel()` | view if C-contiguous, otherwise copy | conditional | O(1) or O(N) |
| `a.flatten()` | always a copy | no | O(N) |
| Integer-array indexing (`a[[0, 2]]`) | always a copy | no | O(k) |
| Boolean mask (`a[a > 0]`) | always a copy | no | O(k) |
| `np.ascontiguousarray(a)` | the same object if already C-contiguous with that dtype, else a copy | conditional | O(1) or O(N) |
| `np.array(a)` | a copy (by default) | no | O(N) |
| `np.asarray(a)` | the same object if nothing needs to change | yes | O(1) |

### NumPy 2.x (NEP 50) Weak Scalar Promotion

Before NumPy 2.0, mixing an array with a Python number looked at the *value* of the number to pick a dtype. Under **NEP 50** Python `int` and `float` are *weak*: they take the dtype of the array.

1. `float32` array + `3.0` stays `float32`. Two arrays promote by the dtype lattice: `float32` + `float64` is `float64`.
2. An in-range Python integer keeps the array's dtype and wraps if the result overflows; an **out-of-range** one is an error. `uint8` `[250]` + 10 gives `[4]`, and `uint8` `[250]` + 300 raises `OverflowError`.

Workflow 3 below runs each of these.

---

## 3. Real Data: A Photograph, 442 Patients and a Million Account Ids

The Ariane 5 failed because nobody checked a range. Three real-data versions of the same check follow. They use data that ships with scikit-learn, so you can run them yourself.

**A photograph.** `load_sample_image("china.jpg")` is a 427 × 640 colour photograph stored as `uint8`, shape `(427, 640, 3)`, 819,840 bytes. (The scikit-learn documentation linked at the end says where the image comes from.) It is exactly what a vision model reads. Two things happen to it in practice: a library wants channels first, and someone subtracts one image from another.

**442 patients.** `load_diabetes(scaled=False)` is a table of 442 patients with 10 measurements in their own units, from Efron, Hastie, Johnstone and Tibshirani's 2004 paper on least-angle regression. Storing it in a smaller dtype shows the price of precision on real values.

**Account ids.** Ids kept in a float feature matrix are the classic silent corruption. The program draws one million ids between 10,000,000 and 95,000,000 (made-up ids, because no real ones should be published) and stores them in `float32`.

Workflows 4 and 5 in section 5 run all three. The results, in short:

| Real-data check | Result |
| :--- | :--- |
| Move the photo's channels first | a **view**, no copy; strides `(1, 1920, 3)`; one `ascontiguousarray` costs 819,840 more bytes |
| Subtract neighbouring pixels in `uint8` | 289,416 of the 291,959 negative differences **wrap to 128 or more** |
| Store the diabetes table as `float16` | 8,840 bytes instead of 35,360, worst relative error 4.8 × 10⁻⁴ |
| One million ids in `float32` | 22,195 of the 994,245 distinct ids **merge with another** |

---

## 4. Zero-Copy Strided Views Across Systems Languages (`carousel`)

NumPy's design (a base buffer, a shape, strides and an offset) is the pattern used wherever arrays are shared without copying: NumPy itself, a TypeScript `Float32Array` over an `ArrayBuffer`, a Go slice over a flat array, a C# `Span<float>`. The four programs below build a strided view and transpose it in O(1). (The Python program was run and prints what its `__main__` block shows: shape `(2, 3)` strides `(24, 8)` for the array, `(8, 24)` for the transpose, and `Shares upstream buffer: False` for the safe copy.)

````carousel
```python
from __future__ import annotations

import numpy as np


def inspect_layout(arr: np.ndarray, label: str) -> None:
    """Prints shape, byte strides, and contiguity flags for an ndarray."""
    print(
        f"[{label}] shape={arr.shape} dtype={arr.dtype} itemsize={arr.itemsize}B "
        f"strides={arr.strides} nbytes={arr.nbytes}B "
        f"C={arr.flags.c_contiguous} F={arr.flags.f_contiguous}"
    )


def safe_batch_features(raw: np.ndarray, *, max_abs: float = 1e6) -> np.ndarray:
    """Validates numeric bounds and returns an isolated C-contiguous float32 copy."""
    if not np.issubdtype(raw.dtype, np.number):
        raise TypeError(f"Expected numeric dtype, got {raw.dtype}")
    if not np.all(np.isfinite(raw)):
        raise ValueError("Input contains NaN or Inf values")
    if np.max(np.abs(raw)) > max_abs:
        raise ValueError(f"Feature magnitude exceeds safe bound {max_abs}")

    # Note: np.ascontiguousarray returns a VIEW if raw is already C-contiguous float32.
    # Chaining .copy() guarantees an isolated mutable buffer upstream callers cannot alias.
    return np.ascontiguousarray(raw, dtype=np.float32).copy()


if __name__ == "__main__":
    raw = np.arange(6, dtype=np.float64).reshape(2, 3)
    inspect_layout(raw, "raw")
    inspect_layout(raw.T, "raw.T")

    clean = safe_batch_features(raw.T)
    inspect_layout(clean, "safe_copy")
    print("Shares upstream buffer:", np.shares_memory(raw, clean))
```
<!-- slide -->
```typescript
/**
 * Strided zero-copy 2D view over a shared ArrayBuffer via Float32Array—
 * mirroring NumPy's (data, offset, shape, strides) header decoupling.
 */
export class StridedFloat32View {
  readonly data: Float32Array;
  readonly rows: number;
  readonly cols: number;
  readonly rowStride: number; // in elements (bytes / 4)
  readonly colStride: number; // in elements (bytes / 4)
  readonly offset: number;

  constructor(
    buffer: ArrayBuffer,
    rows: number,
    cols: number,
    rowStride = cols,
    colStride = 1,
    offset = 0,
  ) {
    this.data = new Float32Array(buffer);
    this.rows = rows;
    this.cols = cols;
    this.rowStride = rowStride;
    this.colStride = colStride;
    this.offset = offset;
  }

  at(r: number, c: number): number {
    if (r < 0 || r >= this.rows || c < 0 || c >= this.cols) {
      throw new RangeError(`Index (${r}, ${c}) out of bounds (${this.rows}, ${this.cols})`);
    }
    return this.data[this.offset + r * this.rowStride + c * this.colStride];
  }

  /** O(1) zero-copy transpose: swaps dims and strides without touching bytes. */
  transpose(): StridedFloat32View {
    return new StridedFloat32View(
      this.data.buffer,
      this.cols,
      this.rows,
      this.colStride,
      this.rowStride,
      this.offset,
    );
  }
}

const raw = new Float32Array([0, 1, 2, 3, 4, 5]);
const view = new StridedFloat32View(raw.buffer, 2, 3);
const transposed = view.transpose();
console.log("view(1, 2) =", view.at(1, 2), "| transposed(2, 1) =", transposed.at(2, 1));
```
<!-- slide -->
```go
package main

import "fmt"

// StridedView mirrors NumPy's metadata header over a flat contiguous []float32 slice.
type StridedView struct {
	Data      []float32
	Rows      int
	Cols      int
	RowStride int // elements per row step (byteStride / 4)
	ColStride int // elements per col step (byteStride / 4)
	Offset    int
}

func NewRowMajorView(data []float32, rows, cols int) (StridedView, error) {
	if rows*cols > len(data) {
		return StridedView{}, fmt.Errorf("buffer length %d too small for (%d,%d)", len(data), rows, cols)
	}
	return StridedView{Data: data, Rows: rows, Cols: cols, RowStride: cols, ColStride: 1}, nil
}

// Transpose swaps shape and strides in O(1) with zero heap allocations.
func (v StridedView) Transpose() StridedView {
	return StridedView{
		Data:      v.Data,
		Rows:      v.Cols,
		Cols:      v.Rows,
		RowStride: v.ColStride,
		ColStride: v.RowStride,
		Offset:    v.Offset,
	}
}

func (v StridedView) At(r, c int) float32 {
	if r < 0 || r >= v.Rows || c < 0 || c >= v.Cols {
		panic("index out of bounds")
	}
	return v.Data[v.Offset+r*v.RowStride+c*v.ColStride]
}

func main() {
	buf := []float32{0, 1, 2, 3, 4, 5}
	mat, _ := NewRowMajorView(buf, 2, 3)
	tr := mat.Transpose()
	fmt.Printf("mat(1,2)=%.0f, tr(2,1)=%.0f, shares backing array=%v\n",
		mat.At(1, 2), tr.At(2, 1), &mat.Data[0] == &tr.Data[0])
}
```
<!-- slide -->
```csharp
using System;

namespace ML.MemoryLayout;

/// <summary>
/// Stack-allocated strided view over a contiguous float[] buffer without copying elements.
/// </summary>
public readonly ref struct StridedSpan2D
{
    private readonly Span<float> _data;
    public int Rows { get; }
    public int Cols { get; }
    public int RowStride { get; }
    public int ColStride { get; }

    public StridedSpan2D(Span<float> data, int rows, int cols, int rowStride, int colStride = 1)
    {
        if (rows * cols > data.Length && rowStride == cols)
            throw new ArgumentException("Backing span is smaller than shape.");
        _data = data;
        Rows = rows;
        Cols = cols;
        RowStride = rowStride;
        ColStride = colStride;
    }

    public ref float this[int row, int col] => ref _data[row * RowStride + col * ColStride];

    public StridedSpan2D Transpose() =>
        new(_data, Cols, Rows, ColStride, RowStride);
}
```
````

---

## 5. Practical Hands-On Verification Workflows (Python 3.13 + NumPy 2.5.5)

Each workflow was run locally on **Python 3.13.14, NumPy 2.5.5, pandas 3.1.2 and scikit-learn 1.10**. NumPy does not run in the page yet, so the output is shown as captured. Timings depend on the machine; the memory sizes and the shape of the timing curve do not.

### Workflow 1: Views, Copies and Read-Only Buffers

The program is in section 1.4, with its output.

### Workflow 2: Memory and the Price of Walking Against the Grain

```python
import statistics
import sys
import time

import numpy as np

N = 1_000_000
py_list = [float(i) for i in range(N)]
py_bytes = sys.getsizeof(py_list) + N * sys.getsizeof(0.0)
arr64 = np.arange(N, dtype=np.float64)
print(f"list[float]      {py_bytes / 1024**2:6.2f} MB")
for dtype in (np.float64, np.float32, np.float16):
    a = np.empty(N, dtype=dtype)  # only the size matters here
    print(f"ndarray {a.dtype}  {a.nbytes / 1024**2:6.2f} MB   ({py_bytes / a.nbytes:.1f}x smaller than the list)")


def best_ms(fn, repeats=7):
    times = []
    for _ in range(repeats):
        t0 = time.perf_counter()
        fn()
        times.append((time.perf_counter() - t0) * 1000)
    return min(times)


print()
print(f"sum of {N:,} numbers: list {best_ms(lambda: sum(py_list)):.2f} ms, ndarray {best_ms(arr64.sum):.3f} ms (best of 7)")

# Row sums against column sums of a C-ordered matrix, written as Python loops over slices.
print()
for side in (512, 1024, 2048, 4096):
    mat = np.ones((side, side), dtype=np.float32)
    rows = best_ms(lambda: [mat[i, :].sum() for i in range(side)], 5)
    cols = best_ms(lambda: [mat[:, j].sum() for j in range(side)], 5)
    print(f"{side:4d} x {side:<4d} float32 ({mat.nbytes / 1024**2:5.1f} MB): rows {rows:7.2f} ms, columns {cols:7.2f} ms, ratio {cols / rows:.1f}")
```

**Observed Output:**

```text
list[float]       30.95 MB
ndarray float64    7.63 MB   (4.1x smaller than the list)
ndarray float32    3.81 MB   (8.1x smaller than the list)
ndarray float16    1.91 MB   (16.2x smaller than the list)

sum of 1,000,000 numbers: list 5.55 ms, ndarray 0.217 ms (best of 7)

 512 x 512  float32 (  1.0 MB): rows    0.39 ms, columns    0.45 ms, ratio 1.2
1024 x 1024 float32 (  4.0 MB): rows    0.63 ms, columns    2.89 ms, ratio 4.6
2048 x 2048 float32 ( 16.0 MB): rows    1.73 ms, columns   14.95 ms, ratio 8.7
4096 x 4096 float32 ( 64.0 MB): rows    8.79 ms, columns  161.53 ms, ratio 18.4
```

![On log scales, the time to sum every row and every column of a C-ordered float32 matrix of 1, 4, 16 and 64 MB. Rows stay quick; columns grow faster, about 18 times the row time at 64 MB.](images/row-vs-column-time.svg)

What to notice:

- **The sizes are exact**: 30.95 MB for the list, 7.63, 3.81 and 1.91 MB for `float64`, `float32` and `float16`.
- **The sum is about 26 times faster** on the array (5.55 ms against 0.217 ms, best of seven). A timing varies, but not by that much.
- **Row against column.** At 1 MB the matrix fits in cache and rows and columns cost about the same (ratio 1.2). The matrix has to be big enough to leave the cache for the order to matter, and at 64 MB the column loop is 18 times slower. An earlier run of this same program gave 7.1 at 16 MB, against 8.7 here: expect the shape of the curve, not the second digit.
- **NumPy's whole-array reductions are not the problem.** `mat.sum(axis=0)` is fast because NumPy's C loops walk memory in order. The penalty is for *your* Python loops over strided slices.

### Workflow 3: NEP 50, the Edges of `float16` and `float32`, and `uint8` Wraparound

```python
import numpy as np

print("NumPy", np.__version__)

# a Python float is "weak": it takes the dtype of the array it meets
f32 = np.array([1.5, 2.5], dtype=np.float32)
print("float32 array + 3.0       ->", (f32 + 3.0).dtype)
print("float32 array + float64 array ->", (f32 + np.array([1.0])).dtype)

# the edge of float16: 65504 is the largest finite value; 65519 rounds down to it; 65520 rounds up to infinity
with np.errstate(over="ignore"):
    print("float16 of 65504, 65519, 65520:", np.array([65504.0, 65519.0, 65520.0]).astype(np.float16))
print("float16 spacing at 2048 and 40000:", np.spacing(np.float16(2048)), np.spacing(np.float16(40000)))

# the edge of float32: every integer to 2**24 is exact, then the odd ones go
big = np.float32(16_777_216.0)
print("float32: 2**24 + 1 == 2**24 ->", (big + np.float32(1.0)) == big)
print("float32 spacing at 2**24 and 9.5e7:", np.spacing(big), np.spacing(np.float32(95_000_000)))

# uint8 wraps; an out-of-range Python integer is refused
u8 = np.array([250], dtype=np.uint8)
print("uint8 250 + 10 ->", u8 + 10)
print("uint8 10 - 20  ->", np.array([10], dtype=np.uint8) - np.array([20], dtype=np.uint8))
try:
    u8 + 300
except OverflowError as err:
    print("uint8 250 + 300 -> OverflowError:", err)

# the conversion the Ariane 5 got wrong, in NumPy: a float forced into int16
with np.errstate(invalid="ignore"):
    print("float64 40000.0 as int16:", np.array([40000.0]).astype(np.int16))
```

**Observed Output:**

```text
NumPy 2.5.5
float32 array + 3.0       -> float32
float32 array + float64 array -> float64
float16 of 65504, 65519, 65520: [6.55e+04 6.55e+04      inf]
float16 spacing at 2048 and 40000: 2.0 32.0
float32: 2**24 + 1 == 2**24 -> True
float32 spacing at 2**24 and 9.5e7: 2.0 8.0
uint8 250 + 10 -> [4]
uint8 10 - 20  -> [246]
uint8 250 + 300 -> OverflowError: Python integer 300 out of bounds for uint8
float64 40000.0 as int16: [-25536]
```

What to notice:

- `float32` + `3.0` stays `float32`; `float32` + `float64` is `float64`.
- **`float16` 65,519 rounds down to 65,504 and 65,520 rounds to `inf`.** The top of the range is not a cliff at 65,504; numbers up to 65,519 are quietly rounded down.
- **The spacing at 40,000 is 32** and at 2,048 it is 2, which is why 40,015 and 40,000 cannot be told apart.
- **`float64` 40,000.0 to `int16` gave −25,536** on this machine. That is wraparound, the quiet cousin of the Ariane's exception. What a C-style cast does with a value that does not fit is not something to rely on.

### Workflow 4: A Real Photograph in `uint8`

```python
import numpy as np
from sklearn.datasets import load_sample_image

img = load_sample_image("china.jpg")  # a photograph shipped with scikit-learn: 427 x 640 pixels, 3 colour channels, 8 bits each
print("image:", img.shape, img.dtype, "strides", img.strides, "nbytes", img.nbytes)

# Channels first, as most deep-learning libraries want it: a reorder of the header, no copy.
chw = img.transpose(2, 0, 1)
print("channels first:", chw.shape, "strides", chw.strides, "shares memory:", np.shares_memory(img, chw), "C-contiguous:", chw.flags.c_contiguous)
fixed = np.ascontiguousarray(chw)
print("after ascontiguousarray:", fixed.strides, "shares memory:", np.shares_memory(img, fixed), "extra bytes:", fixed.nbytes)

# The difference of two uint8 photos: shift the picture by one column and subtract.
a, b = img[:, 1:], img[:, :-1]
wrong = a - b                                        # uint8 - uint8 wraps
right = a.astype(np.int16) - b.astype(np.int16)      # widen first
print()
print("pixels where the right-hand neighbour is darker:", int((right < 0).sum()), "of", right.size)
print("the same pixels in the uint8 difference are >= 128:", int((wrong[right < 0] >= 128).sum()), "of", int((right < 0).sum()))
print("example: 10 - 20 in uint8 =", np.array([10], dtype=np.uint8) - np.array([20], dtype=np.uint8))
print("uint8 difference: min", wrong.min(), "max", wrong.max(), "| int16 difference: min", right.min(), "max", right.max())

# Mean brightness: the dtype of the accumulator matters.
print()
print("mean pixel value, float64 accumulate:", round(float(img.mean()), 4))
print("sum in uint8 on one row of 640 pixels:", int(img[0].sum(dtype=np.uint8)), "against the true", int(img[0].sum(dtype=np.int64)))

# Scaling to [0, 1] and storing as float32 costs four times the bytes.
f32 = img.astype(np.float32) / 255.0
print("as float32:", f32.nbytes, "bytes,", f32.nbytes // img.nbytes, "times the uint8 image")
```

**Observed Output:**

```text
image: (427, 640, 3) uint8 strides (1920, 3, 1) nbytes 819840
channels first: (3, 427, 640) strides (1, 1920, 3) shares memory: True C-contiguous: False
after ascontiguousarray: (273280, 640, 1) shares memory: False extra bytes: 819840

pixels where the right-hand neighbour is darker: 291959 of 818559
the same pixels in the uint8 difference are >= 128: 289416 of 291959
example: 10 - 20 in uint8 = [246]
uint8 difference: min 0 max 255 | int16 difference: min -237 max 221

mean pixel value, float64 accumulate: 143.7023
sum in uint8 on one row of 640 pixels: 106 against the true 440682
as float32: 3279360 bytes, 4 times the uint8 image
```

What to notice:

- **Channels first is a view.** `transpose(2, 0, 1)` shares memory and is no longer C-contiguous; strides `(1, 1920, 3)` mean "step one byte for the next channel". Code that needs contiguous NCHW bytes pays for one `ascontiguousarray`, 819,840 bytes, once.
- **The `uint8` difference is wrong in most of the places it matters.** Of the 291,959 pixels where the right neighbour is darker, 289,416 come out as 128 or more, so an edge detector sees a *bright* step where there is a dark one. Widening first (`int16`) gives the true range, −237 to 221. The 2,543 others are the ones that differ by more than 128, which wrap to a value under 128 and are still wrong.
- **The accumulator matters.** The sum of one row in `uint8` gave 106 where the true sum is 440,682.
- **Scaling to [0, 1] in `float32` costs four times the bytes.**

### Workflow 5: Patients, Ids and a Memory Budget

```python
import numpy as np
from sklearn.datasets import load_diabetes

# Real tabular data: 442 diabetes patients, 10 columns in their own units (age in years, bmi, blood pressure, six blood measurements).
X = load_diabetes(scaled=False).data
print("diabetes:", X.shape, X.dtype, X.nbytes, "bytes")
for dtype in (np.float32, np.float16):
    small = X.astype(dtype)
    rel = np.abs(small.astype(np.float64) - X) / np.abs(X)
    print(f"as {np.dtype(dtype).name:8s}: {small.nbytes:5d} bytes, worst relative error {rel.max():.2e}, mean {rel.mean():.2e}")

# A float16 column that really is large: the cholesterol-like column is small here, so scale one column by 1000 to show the ceiling.
col = X[:, 3] * 1000.0
with np.errstate(over="ignore"):
    half = col.astype(np.float16)
print("blood pressure x 1000, largest", col.max(), "-> float16 non-finite values:", int((~np.isfinite(half)).sum()), "of", len(half))

# Account ids kept in a float32 feature matrix.
ids = np.array([16_777_216, 16_777_217, 16_777_218, 95_000_001], dtype=np.int64)
as_f32 = ids.astype(np.float32)
print("\nids as int64  :", ids.tolist())
print("ids as float32:", as_f32.astype(np.int64).tolist())
rng = np.random.default_rng(0)
many = rng.integers(10_000_000, 95_000_000, size=1_000_000, dtype=np.int64)
unique64, unique32 = np.unique(many).size, np.unique(many.astype(np.float32)).size
print(f"1,000,000 ids drawn from 10,000,000-95,000,000: {unique64:,} distinct as int64, {unique32:,} as float32 ({unique64 - unique32:,} merged)")

# The memory budget of exercise 2, computed.
rows, cols = 2_000_000, 512
for dtype in (np.float64, np.float32, np.float16):
    print(f"{rows:,} x {cols} as {np.dtype(dtype).name}: {rows * cols * np.dtype(dtype).itemsize / 1024**3:.2f} GiB")
```

**Observed Output:**

```text
diabetes: (442, 10) float64 35360 bytes
as float32 : 17680 bytes, worst relative error 5.19e-08, mean 6.54e-09
as float16 :  8840 bytes, worst relative error 4.83e-04, mean 5.51e-05
blood pressure x 1000, largest 133000.0 -> float16 non-finite values: 438 of 442

ids as int64  : [16777216, 16777217, 16777218, 95000001]
ids as float32: [16777216, 16777216, 16777218, 95000000]
1,000,000 ids drawn from 10,000,000-95,000,000: 994,245 distinct as int64, 972,050 as float32 (22,195 merged)
2,000,000 x 512 as float64: 7.63 GiB
2,000,000 x 512 as float32: 3.81 GiB
2,000,000 x 512 as float16: 1.91 GiB
```

What to notice:

- **`float32` is safe for these features** (worst relative error 5.2 × 10⁻⁸) and halves the memory. **`float16` is safe for the raw table too** (4.8 × 10⁻⁴) *as long as the values are small*; scaling one column by 1,000 sent 438 of the 442 values to `inf`.
- **Ids are not features.** In `float32`, 16,777,217 became 16,777,216 and 95,000,001 became 95,000,000. Of one million ids drawn at random, 22,195 landed on a number another id already had.
- **The memory budget of exercise 2**: 2,000,000 × 512 numbers need 7.63 GiB in `float64`, 3.81 GiB in `float32` and 1.91 GiB in `float16`.

---

## 6. Hands-On Exercises and Independent Challenge

### Practical Exercises

1. **Stride decoder.** Write `element_byte_offset(arr, idx)` using only `arr.strides` and `idx`. Check it on `np.arange(120, dtype=np.int16).reshape(4, 5, 6)` and on its `.transpose(2, 0, 1)`.
2. **Memory budget.** How much RAM does a table of 2,000,000 rows and 512 features take in `float64`, `float32` and `float16`? Which fits in an 8 GB container that also needs room for optimizer state?
3. **A view-or-copy test.** Write a test that fails if someone replaces `.flatten()` with `.ravel()` in a function that hands out mini-batches.

<details><summary>Answers, from a run</summary>

```python
import numpy as np


def element_byte_offset(arr: np.ndarray, idx: tuple[int, ...]) -> int:
    """Exercise 1: the whole of NumPy's addressing, from the strides alone."""
    return sum(i * s for i, s in zip(idx, arr.strides))


a = np.arange(120, dtype=np.int16).reshape(4, 5, 6)   # the value stored at a position is its position in the buffer
t = a.transpose(2, 0, 1)
print("a:", a.shape, a.strides, "  t:", t.shape, t.strides)
ok = all(element_byte_offset(t, idx) == int(t[idx]) * t.itemsize for idx in np.ndindex(*t.shape))
print("offset from strides equals the true byte position, all", t.size, "elements of the transpose:", ok)
print("t shares memory with a:", np.shares_memory(a, t), "| t.reshape(-1) shares:", np.shares_memory(a, t.reshape(-1)), "| a.reshape(-1) shares:", np.shares_memory(a, a.reshape(-1)))

# Exercise 3: the test that catches flatten swapped for ravel
dataset = np.arange(12, dtype=np.float32).reshape(3, 4)
for name, make in [("flatten", lambda d: d.flatten()), ("ravel", lambda d: d.ravel()), ("reshape(-1)", lambda d: d.reshape(-1))]:
    batch = make(dataset.copy())
    cached = dataset.copy()
    batch2 = make(cached)
    batch2[0] = -999.0
    print(f"{name:12s} mutating the batch changes the cached array: {cached[0, 0] == -999.0}")

# Checkpoint 1: a video tensor
frames = np.zeros((100, 64, 64, 3), dtype=np.uint8)
moved = np.transpose(frames, (0, 3, 1, 2))
print("frames:", frames.nbytes, "bytes, strides", frames.strides, "| channels first:", moved.shape, moved.strides, "C-contiguous:", moved.flags.c_contiguous)

# Checkpoint 2: ascontiguousarray is not a copy when nothing needs changing
caller = np.ones((3, 4), dtype=np.float32)
buf = np.ascontiguousarray(caller, dtype=np.float32)
print("ascontiguousarray returned the same object:", buf is caller, "| np.array(..., copy=True) shares:", np.shares_memory(caller, np.array(caller, copy=True)))
print("np.array(existing) shares memory:", np.shares_memory(caller, np.array(caller)), "| np.asarray(existing) shares memory:", np.shares_memory(caller, np.asarray(caller)))

# Checkpoint 3: float16 storage of large values
with np.errstate(over="ignore"):
    print("float16 of 90,000:", np.float16(90_000.0), "| 40,000 and 40,015 become:", float(np.float16(40_000.0)), float(np.float16(40_015.0)))
```

```text
a: (4, 5, 6) (60, 12, 2)   t: (6, 4, 5) (2, 60, 12)
offset from strides equals the true byte position, all 120 elements of the transpose: True
t shares memory with a: True | t.reshape(-1) shares: False | a.reshape(-1) shares: True
flatten      mutating the batch changes the cached array: False
ravel        mutating the batch changes the cached array: True
reshape(-1)  mutating the batch changes the cached array: True
frames: 1228800 bytes, strides (12288, 192, 3, 1) | channels first: (100, 3, 64, 64) (12288, 1, 192, 3) C-contiguous: False
ascontiguousarray returned the same object: True | np.array(..., copy=True) shares: False
np.array(existing) shares memory: False | np.asarray(existing) shares memory: True
float16 of 90,000: inf | 40,000 and 40,015 become: 40000.0 40000.0
```

1. The strides are `(60, 12, 2)` for the array and `(2, 60, 12)` for the transpose, and the function matched the true byte position of all 120 elements of the transpose. The transpose shares memory with the original, `t.reshape(-1)` does not, and `a.reshape(-1)` does.
2. 7.63, 3.81 and 1.91 GiB (workflow 5). `float64` is 7.63 GiB of an 8 GB container and leaves nothing for optimizer state; `float32` or `float16` fit. Pick `float32` unless you have checked the range, the precision, and what the model needs.
3. `flatten` returned a copy, so writing to the batch left the cached array alone; `ravel` and `reshape(-1)` returned views of a contiguous array, and the write reached the cache. The test is: take a copy of the dataset, make a batch, write `-999.0` into it, and assert the dataset is unchanged (and `not np.shares_memory(dataset, batch)`).

</details>

### Independent Challenge

A colleague proposes storing `user_id` (10,000,000 to 95,000,000) beside 90 normalised telemetry features in a single `float32` matrix, "so the whole table is one compact array". Using workflow 5, say what goes wrong and how you would model it.

<details><summary>Answer</summary>

`float32` has a 24-bit significand: integers are exact only up to 2²⁴ = 16,777,216, and above that the gap between neighbours is 2, then 4, then 8. Ids between 10,000,000 and 95,000,000 mostly sit above it, so distinct accounts are stored as the same number: in the run, 16,777,217 became 16,777,216, and **22,195 of one million ids merged with another id**. Joins then attribute one account's events to another, with no error anywhere. Keep ids in an exact `int64` array (8 bytes each) next to the `float32` feature matrix, or use a DataFrame or Arrow table where each column has its own dtype. The mixed matrix would not even be smaller: ids in `int64` cost 8 bytes each, features in `float32` 4.

</details>

---

## 7. Common Mistakes and Troubleshooting

- **Assuming `np.array(existing)` shares memory.** It copies (the run shows `False`). `np.asarray(existing)` shares (`True`); `.copy()` is explicit.
- **Treating `np.empty()` as zeros.** It returns whatever bytes were in that memory. Use `np.zeros()` unless allocation is a measured cost and every element is overwritten.
- **Doing `uint8` image arithmetic before widening.** `10 - 20` is 246. In the photo, 289,416 of the 291,959 negative differences came out as 128 or more. Convert with `.astype(np.float32)` (or `int16`) first.
- **Believing `ascontiguousarray` isolates you.** If the input is already C-contiguous with that dtype it returns **the same object** (the run printed `True`), and your in-place edit changes the caller's data. Use `.copy()` or `np.array(x, copy=True)`.
- **Treating `flags.writeable = False` as a lock on the base only.** Views made afterwards inherit it (workflow 1), which is why it protects shared arrays well. A view created *before* you set the flag keeps its own, still writeable, flag.
- **Casting to `float16` without checking the range**, or putting ids in `float32`.

---

## 8. Operational Validation Checkpoints and Checkpoint Quiz

### Operational Validation Checkpoints

<details><summary><strong>Checkpoint 1: A video tensor, channels first</strong></summary>

`frames` is `uint8`, C-contiguous, shape `(100, 64, 64, 3)`. What are its `nbytes` and `strides`, and what does `np.transpose(frames, (0, 3, 1, 2))` do to them?

**Validation (from the run):** 100 × 64 × 64 × 3 = 1,228,800 bytes, strides `(12288, 192, 3, 1)`. After the transpose the shape is `(100, 3, 64, 64)`, the strides are `(12288, 1, 192, 3)`, `nbytes` is unchanged and nothing was copied, but `C-contiguous` is now `False`. Call `np.ascontiguousarray` once at batch assembly if the next stage needs contiguous NCHW bytes.

</details>

<details><summary><strong>Checkpoint 2: A "safe" buffer that is not</strong></summary>

Your function does `buf = np.ascontiguousarray(caller_x, dtype=np.float32)` and then `buf -= buf.mean(axis=0)`. A caller reports that their array changed. Why?

**Validation:** when `caller_x` is already C-contiguous `float32`, `ascontiguousarray` returns the same object (`buf is caller_x` was `True`), so the in-place subtraction edits the caller's data. Use `np.array(caller_x, dtype=np.float32, order="C", copy=True)`.

</details>

<details><summary><strong>Checkpoint 3: Compressing features to `float16`</strong></summary>

An engineer stores session length in milliseconds, items in cart and revenue as `float16` to fit twice the rows. Name two corruptions.

**Validation:** (1) A 90-second session is 90,000 ms and `float16` of 90,000 is `inf`; anything from 65,520 up overflows. (2) Near 40,000 the gap between neighbouring `float16` numbers is 32, so 40,000 and 40,015 both become 40,000. Use `float32` unless a scaled range such as −10 to +10 has been checked.

</details>

### Checkpoint Quiz

1. Why does a list of a million floats take 30.95 MB, while `float64` takes 7.63 MB and `float32` takes 3.81 MB?
2. Which two header fields let `arr.T` finish without copying a byte?
3. What is the difference between `arr.T.ravel()` and `arr.T.flatten()`, and which flag says whether `ravel` will copy?
4. Under NEP 50, what dtype is `np.array([1.0], dtype=np.float32) + 2.0`, and what does `np.array([250], dtype=np.uint8) + 300` do?
5. What do `np.float32(16_777_216.0) + np.float32(1.0)` and `np.array([65520.0]).astype(np.float16)` give, and why?

<details><summary>Answers</summary>

1. The list holds a pointer to each float, and each float is its own heap object (about 32 bytes in all for each number). The array holds the raw numbers packed, 8 or 4 bytes each, with one small header for the whole array.
2. `shape` and `strides`. A transpose swaps both tuples and keeps the pointer to the same buffer.
3. Both return a 1-D array, but `flatten` always allocates; `ravel` returns a view only when the array is C-contiguous (`arr.flags.c_contiguous`), so `arr.T.ravel()` on a C-ordered 2-D array copies.
4. `float32` (Python numbers are weak under NEP 50); the second raises `OverflowError`, because 300 does not fit in `uint8`.
5. The first is still 16,777,216, because `float32` has 24 bits of significand and the gap at 2²⁴ is 2. The second is `inf`: 65,520 is the point at which rounding goes past the largest finite `float16`, 65,504.

</details>

---

## 9. Interview Practice

**Q1. What is the difference between a view and a copy in NumPy, and how do you tell which you have?**
A view is a new header (shape, strides, offset) on the same buffer; a copy has its own buffer. `np.shares_memory(a, b)` answers exactly; `b.base is a` is a quick hint. Basic slices, transposes and compatible reshapes are views; integer-array and boolean indexing, `flatten` and `np.array(x)` are copies; `ravel` and `ascontiguousarray` depend on the strides.

**Q2. A function standardises a mini-batch in place and corrupts the training set. What happened and how do you prevent it?**
The batch was a view of the training array, so the in-place edit wrote through. Return copies at module boundaries, or mark shared arrays read-only (`flags.writeable = False`, inherited by later views), and add a CI assertion with `np.shares_memory`.

**Q3. Why is summing a matrix column by column slower than row by row, if the arithmetic is identical?**
In a C-ordered array a row is one block of memory and a column is a stride apart, so the column loop touches a new cache line for every element and uses a fraction of each. Once the matrix is larger than the cache the gap grows (about 18 times at 64 MB in this module's run). NumPy's own reductions avoid it by walking memory in order.

**Q4. Why is `float32` a poor type for ids, and what would you use?**
It stores integers exactly only up to 2²⁴ = 16,777,216; above that distinct ids collapse onto the same number. Use `int64` for ids, in their own array or column.

**Q5. What changed for Python scalars in NumPy 2 (NEP 50)?**
Python `int` and `float` no longer look at their value to decide the result dtype. They are *weak*: `float32` array + `3.0` is `float32`, and an out-of-range Python integer for the array's dtype raises `OverflowError`.

---

## Further Reading and Sources

- [Ariane 501: Presentation of Inquiry Board report (ESA press release)](https://www.esa.int/Newsroom/Press_Releases/Ariane_501_-_Presentation_of_Inquiry_Board_report): the official summary of the failure of 4 June 1996.
- [Ariane 5 Flight 501 Failure: Report by the Inquiry Board (J. L. Lions, 19 July 1996, a university mirror)](https://csapp.cs.cmu.edu/2e/docs/ariane5rep.html): the full report, including the conversion of a 64-bit float to a 16-bit signed integer and the assumed range.
- [NumPy documentation: the N-dimensional array and its internals](https://numpy.org/doc/stable/dev/internals.html): the layout of the buffer, `shape` and `strides`.
- [NumPy documentation: Data types](https://numpy.org/doc/stable/user/basics.types.html): bit widths and ranges.
- [NumPy documentation: Copies and views](https://numpy.org/doc/stable/user/basics.copies.html): when an operation shares memory and when it allocates.
- [NEP 50: Promotion rules for Python scalars](https://numpy.org/neps/nep-0050-scalar-promotion.html): the NumPy 2 behaviour used in section 2.
- [scikit-learn: `load_sample_image` and `load_diabetes`](https://scikit-learn.org/stable/modules/generated/sklearn.datasets.load_sample_image.html): the photograph and the 442 patients used in section 3.

## Cheat Sheet

> [!cheatsheet] NumPy arrays, dtypes and memory
> ### The moves
> - `a.shape`, `a.strides`, `a.itemsize`, `a.nbytes` read the header.
> - `np.shares_memory(a, b)` says if two arrays share a buffer.
> - `a.flags.c_contiguous` says if `ravel` can be a view.
> - `a.copy()` or `np.array(a, copy=True)` gives an isolated buffer.
> - `a.flags.writeable = False` guards a shared array; later views inherit it.
> - `a.astype(np.int16)` widens before you subtract `uint8` data.
>
> ### Decide
> - View or copy: basic slice, `a.T`, `ravel` on C-contiguous data are views.
> - Integer-array index, boolean mask, `flatten`, `np.array(a)` always copy.
> - Need contiguous channels-first bytes: `np.ascontiguousarray` once, at batch assembly.
> - Features in `float32`; ids in `int64`, never in `float32`.
> - `float16` only after you check the range.
>
> ### Numbers worth remembering
> - 1,000,000 numbers: list 30.95 MB, `float64` 7.63 MB, `float32` 3.81 MB, `float16` 1.91 MB.
> - `uint8` holds 0 to 255; `int16` holds -32,768 to 32,767.
> - `float16` tops out at 65,504; the gap at 40,000 is 32.
> - `float32` is exact for integers up to 2**24 = 16,777,216.
> - Column loop vs row loop on 64 MB: 18.4 times slower.
> - 2,000,000 x 512 values: 7.63 GiB, 3.81 GiB, 1.91 GiB.
>
> ### Traps
> - `uint8` 250 + 10 gives 4 and 10 - 20 gives 246, with no error.
> - `np.array(x)` copies; `np.asarray(x)` does not.
> - `np.ascontiguousarray(x)` can return the same object, so an in-place edit hits the caller.
> - `a.T.ravel()` copies silently; `a.ravel()` does not.
> - `float16` of 65,520 is `inf`; 16,777,217 in `float32` is stored as 16,777,216.
> - 22,195 of 1,000,000 ids merged when stored as `float32`.
>
> ### Before you ship
> - [ ] Every dtype narrowing was checked against the value range.
> - [ ] `uint8` data is widened before subtraction or summing.
> - [ ] Ids are in an exact integer dtype.
> - [ ] Functions that edit in place were checked with `np.shares_memory`.
> - [ ] Shared arrays are marked read-only.

## Next

Continue to **[Module 02: NumPy Indexing, Boolean Masks, Broadcasting, and Vectorization](../02-numpy-indexing-slicing-and-broadcasting/README.md)** to see how shape alignment, masks and broadcasting remove Python loops.
