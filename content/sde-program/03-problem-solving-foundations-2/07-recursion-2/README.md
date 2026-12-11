# Recursion 2

<!-- hero: recursion -->
**Track 03: Problem Solving Foundations 2 · Lecture 23 of 182 · Day 24** · Prerequisites: [Recursion 1](../06-recursion-1/README.md) (lecture 22): the base case, the recursive case and the call stack; [Strings](../05-strings/README.md) (lecture 21): indexes and slices; [Number Systems and Bit Manipulation](../../02-problem-solving-foundations-1/02-number-systems-and-bit-manipulation/README.md) (lecture 5): binary and bits

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/03-problem-solving-foundations-2/07-recursion-2.pdf) (8 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Shrink a list or a text in one of two ways.** Take one item off and ask about the rest, which makes n + 1 calls that are n + 1 deep, or cut it in half, which makes 2n − 1 calls but only about log₂ n deep: 1,000 items make 1,999 calls with 11 waiting at most.
> 2. **Pass positions, not slices.** A slice copies everything that is left, at every call: 200 items copy 19,900 items in all (n(n − 1) / 2), and a linear job becomes a quadratic one.
> 3. **Halve the exponent.** xⁿ one factor at a time takes n + 1 calls; halving takes about log₂ n: 5 calls for n = 10 and 61 for n = 10¹⁸. Ask for the half twice and the calls come back: 31, 255 and 1,023 for n = 10, 100 and 500.
> 4. **A row can be read from its parent.** In the kth symbol grammar, place k of a row comes from place (k + 1) // 2 of the row above, so any symbol of row 30, which has 536,870,912 of them, takes 30 calls.
> 5. **Count the tree.** The time is the number of calls times the work in each call, and the stack memory is the depth: one call on n − 1 is n, one on n / 2 is log n, two on n − 1 is 2ⁿ (131,071 calls for n = 16), and copying the rest each time is n² / 2.

## Roadmap

Recursion 1 shrank a number: `n - 1`, `n // 10`. A list or a text shrinks too, and there are two ways to do it that cost very different amounts: take one item off and ask about the rest, or cut it in half and ask about both halves. This lecture works through both on lists and on text, and then through three problems that each rest on one new idea: halving the exponent of a power, asking a row of a grammar about its parent instead of building it, and building a list on the way back from a smaller one.

It ends with the skill that decides whether a recursion is usable at all: counting its calls, its depth and the work in each call. Every number in this lecture that says "calls" was counted by a program that ran the recursion, and the examples print it.

After this lecture you will be able to:

- cut a list or a text down by one item or by half, and say what each way costs in calls and in stack depth
- pass positions and not slices, and say what a slice costs when it is made at every call
- write the power function by halving the exponent, with a modulus, and avoid asking for the half twice
- find the kth symbol of a grammar row without building the row, by asking its parent
- write a recursion that builds a list on the way back, such as the Gray code, and one that chains until a condition holds, such as the magic number
- count the calls, the depth and the work of a recursion, and match it with one of six shapes

> [!key] A recursion on a list or a text shrinks it by one item or by half, and that choice sets the cost: one item makes n calls that are n deep, half makes only about log n deep, and two calls on n − 1 make 2ⁿ. Pass positions and not copies, and count the calls, the depth and the work in each call before you trust a recursion with a large input.

## A story: twenty questions

A friend thinks of a whole number from 1 to 1,000,000, and you may ask yes-or-no questions. (This game is made up to show an idea.) You could ask "is it 1?", "is it 2?" and so on, which takes up to 999,999 questions. Or you could ask "is it more than 500,000?", and whatever the answer, half of the numbers are gone. Ask the same kind of question about what is left, and the range goes 1,000,000, 500,000, 250,000, 125,000, and after 20 questions at most one number is left, because 2²⁰ is 1,048,576, which is more than a million.

That is a recursion: a question about a range is answered by one question and then the same question about half the range, and the base case is a range of one number. It is also the move this lecture uses three times. Cutting a list in half, cutting the exponent of a power in half and, in the other direction, walking up from a place to its parent are all ways to turn a problem of size n into a problem of size n / 2, and a million becomes 20.

## Two ways to shrink a list or a text

Recursion 1 shrank a number by one (`n - 1`) or by a digit (`n // 10`). A list or a text can be shrunk too. There are two shapes:

| | Peel one off | Cut in half |
|---|---|---|
| The call | the item at i, and a call on the items after it | a call on the left half and a call on the right half |
| Base case | no items left | 0 or 1 items left |
| Calls for n items | n + 1 | 2n − 1 |
| Calls waiting at once (the depth) | n + 1 | about log₂ n + 1 |
| Good at | a job that must look at the items in order | a job whose parts can be combined |

Both look at every item once, so they cost about the same time. They differ in the **depth**, which is the memory of the call stack and, in Python, whether the recursion works at all.

### Peel one item off

The sum of a list is its first item plus the sum of the rest. The code below does it twice. The first version passes the **position** `i` down the calls, and the list is never copied. The second takes `items[1:]` for the rest, which is shorter to write and makes a new list at every call.

````carousel

```python
# Add up a list by position: the item at i, plus the sum of the items after it.
def total(items, i=0):
    if i == len(items):           # base case: no items left
        return 0
    return items[i] + total(items, i + 1)

# The same by slicing: every call makes a copy of everything still left.
copied = 0

def total_slices(items):
    global copied
    if not items:
        return 0
    rest = items[1:]
    copied += len(rest)
    return items[0] + total_slices(rest)

nums = [4, 8, 15, 16, 23, 42]
print("by position:", total(nums))
print("by slicing: ", total_slices(nums), "- copied", copied, "items")

copied = 0
total_slices(list(range(1, 201)))
print("200 items by slicing copied", copied, "items")
```

```text
by position: 108
by slicing:  108 - copied 15 items
200 items by slicing copied 19900 items
```

<!-- slide -->

```javascript
// Add up a list by position: the item at i, plus the sum of the items after it.
function total(items, i = 0) {
  if (i === items.length) return 0; // base case: no items left
  return items[i] + total(items, i + 1);
}

// The same by slicing: every call makes a copy of everything still left.
let copied = 0;

function totalSlices(items) {
  if (items.length === 0) return 0;
  const rest = items.slice(1);
  copied += rest.length;
  return items[0] + totalSlices(rest);
}

const nums = [4, 8, 15, 16, 23, 42];
console.log("by position:", total(nums));
console.log("by slicing: ", totalSlices(nums), "- copied", copied, "items");

copied = 0;
totalSlices(Array.from({ length: 200 }, (_, k) => k + 1));
console.log("200 items by slicing copied", copied, "items");
```

```text
by position: 108
by slicing:  108 - copied 15 items
200 items by slicing copied 19900 items
```

````

Slicing copies `n − 1` items at the first call, `n − 2` at the second and so on, which adds up to 1 + 2 + … + (n − 1) = n(n − 1) / 2: 15 for 6 items, and 19,900 for 200. A job of about n steps has become one of about n² / 2. So **pass positions down the calls, and slice only when the lists are small.** The palindrome check of the last lecture passed two places down the calls for the same reason, and the same trap is in every recursion on a text.

Peeling has a second cost. Each call waits for the next, so a list of n items needs n + 1 frames at once, and in Python a list of 1,000 items, summed by position, already raises a `RecursionError`: the default limit is 1,000 frames. A loop has no such limit. If a recursion over a list has to handle a long list, it needs the second shape.

### Cut the list in half

To add the items from `lo` up to, but not including, `hi`: if there are none the answer is 0, if there is one it is that item, and otherwise cut the range at the middle, add each half, and add the two answers. The calls form a tree, and the tree is only about log₂ n levels tall.

```mermaid
flowchart TD
  A["items 0-3<br>(call 1)"] --> B["items 0-1<br>(call 2)"]
  A --> C["items 2-3<br>(call 5)"]
  B --> D["item 0<br>(call 3)"]
  B --> E["item 1<br>(call 4)"]
  C --> F["item 2<br>(call 6)"]
  C --> G["item 3<br>(call 7)"]
```

Figure: four items make 7 calls, and at most 3 are waiting at once: the first call, one of its two halves, and one of that half's two items.

````carousel

```python
calls = 0
deepest = 0

# Cut the range in half, add the two halves. A range of 0 or 1 items is
# answered directly. `depth` counts the calls waiting, this one included.
def total_halves(items, lo, hi, depth=1):
    global calls, deepest
    calls += 1
    deepest = max(deepest, depth)
    if hi - lo == 0:
        return 0
    if hi - lo == 1:
        return items[lo]
    mid = (lo + hi) // 2
    left = total_halves(items, lo, mid, depth + 1)
    right = total_halves(items, mid, hi, depth + 1)
    return left + right

print("   n   calls  deepest")
for n in [1, 2, 4, 8, 100, 1000]:
    items = list(range(1, n + 1))
    calls = deepest = 0
    answer = total_halves(items, 0, n)
    assert answer == n * (n + 1) // 2
    print(f"{n:>4} {calls:>7} {deepest:>8}")
```

```text
   n   calls  deepest
   1       1        1
   2       3        2
   4       7        3
   8      15        4
 100     199        8
1000    1999       11
```

<!-- slide -->

```javascript
let calls = 0;
let deepest = 0;

// Cut the range in half, add the two halves. A range of 0 or 1 items is
// answered directly. `depth` counts the calls waiting, this one included.
function totalHalves(items, lo, hi, depth = 1) {
  calls += 1;
  deepest = Math.max(deepest, depth);
  if (hi - lo === 0) return 0;
  if (hi - lo === 1) return items[lo];
  const mid = Math.floor((lo + hi) / 2);
  const left = totalHalves(items, lo, mid, depth + 1);
  const right = totalHalves(items, mid, hi, depth + 1);
  return left + right;
}

console.log("   n   calls  deepest");
for (const n of [1, 2, 4, 8, 100, 1000]) {
  const items = Array.from({ length: n }, (_, k) => k + 1);
  calls = deepest = 0;
  const answer = totalHalves(items, 0, n);
  if (answer !== (n * (n + 1)) / 2) throw new Error("wrong sum");
  const pad = (value, width) => String(value).padStart(width);
  console.log(`${pad(n, 4)} ${pad(calls, 7)} ${pad(deepest, 8)}`);
}
```

```text
   n   calls  deepest
   1       1        1
   2       3        2
   4       7        3
   8      15        4
 100     199        8
1000    1999       11
```

````

For n items the program counts 2n − 1 calls: 7 for 4 items, 15 for 8, 1,999 for 1,000. The depth grows by one each time n doubles: 4, then 8, then 11 for 1,000 items. Peeling the same 1,000 items takes 1,001 calls, all of them waiting at once, which is the whole difference. A million items would make 1,999,999 calls with only 21 waiting at once.

Cutting in half does not make a sum faster: it still adds n − 1 times. It makes the **memory** small, and it is the shape of every divide-and-conquer algorithm. Merge sort, binary search and the fast power below all cut the problem in half, and what makes them fast is what they do with the halves.

## Recursion on text: building the answer on the way back

A text is a sequence like a list, so the same two shapes apply, with one difference: a text cannot be changed, so a recursion that returns a text builds a new one. The two programs below show the two directions. `compress` reads a run of equal characters, writes its character and its length, and asks the same question about the text after the run. `to_binary` writes a number in base 2, and builds the answer **on the way back**: the last bit, `n % 2`, is added after the call for `n // 2` returns, which is why the bits come out in order and not backwards.

````carousel

```python
# Compress a text by runs: "aaabcc" becomes "a3b1c2". The first run is
# counted, then the same question is asked about the text after it.
def compress(text, i=0):
    if i == len(text):                # base case: nothing left to read
        return ""
    j = i
    while j < len(text) and text[j] == text[i]:
        j += 1
    return text[i] + str(j - i) + compress(text, j)

for text in ["aaabcc", "abc", "zzzzzzzzzz", "a", ""]:
    print(repr(text), "->", repr(compress(text)))

# A whole number in binary: the last bit is n % 2, the rest is n // 2.
# The text is built on the way back up, so the bits come out in order.
def to_binary(n):
    if n < 2:                         # base case: one bit
        return str(n)
    return to_binary(n // 2) + str(n % 2)

for n in [1, 2, 5, 13, 90, 1023]:
    assert to_binary(n) == bin(n)[2:]
    print(n, "->", to_binary(n))
```

```text
'aaabcc' -> 'a3b1c2'
'abc' -> 'a1b1c1'
'zzzzzzzzzz' -> 'z10'
'a' -> 'a1'
'' -> ''
1 -> 1
2 -> 10
5 -> 101
13 -> 1101
90 -> 1011010
1023 -> 1111111111
```

<!-- slide -->

```javascript
// Compress a text by runs: "aaabcc" becomes "a3b1c2". The first run is
// counted, then the same question is asked about the text after it.
function compress(text, i = 0) {
  if (i === text.length) return ""; // base case: nothing left to read
  let j = i;
  while (j < text.length && text[j] === text[i]) j++;
  return text[i] + String(j - i) + compress(text, j);
}

for (const text of ["aaabcc", "abc", "zzzzzzzzzz", "a", ""]) {
  console.log(`'${text}'`, "->", `'${compress(text)}'`);
}

// A whole number in binary: the last bit is n % 2, the rest is n // 2.
// The text is built on the way back up, so the bits come out in order.
function toBinary(n) {
  if (n < 2) return String(n); // base case: one bit
  return toBinary(Math.floor(n / 2)) + String(n % 2);
}

for (const n of [1, 2, 5, 13, 90, 1023]) {
  if (toBinary(n) !== n.toString(2)) throw new Error("wrong bits");
  console.log(n, "->", toBinary(n));
}
```

```text
'aaabcc' -> 'a3b1c2'
'abc' -> 'a1b1c1'
'zzzzzzzzzz' -> 'z10'
'a' -> 'a1'
'' -> ''
1 -> 1
2 -> 10
5 -> 101
13 -> 1101
90 -> 1011010
1023 -> 1111111111
```

````

This is the "before or after the call" idea of Recursion 1 on a result that is a text. If `to_binary` added its bit **before** the call, the text would come out reversed. In both programs the input shrinks (a later position, a smaller number), the base case is the smallest input, and the call is trusted to answer the smaller question.

## The power function: halve the exponent

The power xⁿ is x times xⁿ⁻¹, which peels one factor off, and takes n calls. But xⁿ is also the square of xⁿ/² when n is even, and x times that square when n is odd. Wikipedia calls this *exponentiation by squaring*, and says the method needs ⌊log₂ n⌋ squarings and at most ⌊log₂ n⌋ multiplications, against n − 1 multiplications for the trivial method. In words: **the exponent is cut in half at every call, so a number as large as 10¹⁸ takes about 60 calls and not 10¹⁸.**

There is a trap in how the half is used. The function below that asks for the half **twice** (`power_twice`) looks the same, and it makes two recursive calls at every level, so the tree doubles at every level and the calls come back to about 2n. The half has to be worked out once and kept in a variable.

<!-- play: power-steps -->

````carousel

```python
calls = 0

# x to the power n by taking one factor off: n calls deep.
def power_peel(x, n):
    global calls
    calls += 1
    if n == 0:
        return 1
    return x * power_peel(x, n - 1)

# x to the power n by halving the exponent: x^n = (x^(n//2))^2, times x
# when n is odd. The half is worked out once, and used twice.
def power_halve(x, n):
    global calls
    calls += 1
    if n == 0:
        return 1
    half = power_halve(x, n // 2)
    if n % 2 == 0:
        return half * half
    return x * half * half

# The trap: the same halving, but the half is asked for twice.
def power_twice(x, n):
    global calls
    calls += 1
    if n == 0:
        return 1
    if n % 2 == 0:
        return power_twice(x, n // 2) * power_twice(x, n // 2)
    return x * power_twice(x, n // 2) * power_twice(x, n // 2)

print("   n    peel   halve   twice")
for n in [10, 100, 500]:
    row = []
    for fn in [power_peel, power_halve, power_twice]:
        calls = 0
        assert fn(2, n) == 2 ** n
        row.append(calls)
    print(f"{n:>4} {row[0]:>7} {row[1]:>7} {row[2]:>7}")
```

```text
   n    peel   halve   twice
  10      11       5      31
 100     101       8     255
 500     501      10    1023
```

<!-- slide -->

```javascript
let calls = 0;

// x to the power n by taking one factor off: n calls deep.
function powerPeel(x, n) {
  calls += 1;
  if (n === 0n) return 1n;
  return x * powerPeel(x, n - 1n);
}

// x to the power n by halving the exponent: x^n = (x^(n/2))^2, times x
// when n is odd. The half is worked out once, and used twice.
function powerHalve(x, n) {
  calls += 1;
  if (n === 0n) return 1n;
  const half = powerHalve(x, n / 2n);
  if (n % 2n === 0n) return half * half;
  return x * half * half;
}

// The trap: the same halving, but the half is asked for twice.
function powerTwice(x, n) {
  calls += 1;
  if (n === 0n) return 1n;
  if (n % 2n === 0n) return powerTwice(x, n / 2n) * powerTwice(x, n / 2n);
  return x * powerTwice(x, n / 2n) * powerTwice(x, n / 2n);
}

console.log("   n    peel   halve   twice");
for (const n of [10n, 100n, 500n]) {
  const row = [];
  for (const fn of [powerPeel, powerHalve, powerTwice]) {
    calls = 0;
    if (fn(2n, n) !== 2n ** n) throw new Error("wrong power");
    row.push(calls);
  }
  const [a, b, c] = row.map((count) => String(count).padStart(7));
  console.log(`${String(n).padStart(4)} ${a} ${b} ${c}`);
}
```

```text
   n    peel   halve   twice
  10      11       5      31
 100     101       8     255
 500     501      10    1023
```

````

For n = 500 the three functions make 501, 10 and 1,023 calls. The first two are the shapes of the last section: one call on n − 1, and one call on n / 2. The third makes two calls on n / 2, and **two calls on half the size is a call for every item**, which is the same cost as peeling, plus the multiplications. The lesson is the one of the Fibonacci tree in Recursion 1: when a function calls itself twice, check whether the two calls ask the same question.

The numbers xⁿ grow fast. 2 to the power 10¹⁸ has about 3 × 10¹⁷ digits, so no program can hold it, and the problems that ask for a huge power ask for the answer **modulo d**. The rule that makes it work is that `(a * b) % d` is the same as `((a % d) * (b % d)) % d`, so every product can be reduced right away and no number is ever larger than d². With d = 1,000,000,007 a product is below 10¹⁸, which fits in a 64-bit integer. JavaScript's ordinary numbers are exact only up to 2⁵³, which is about 9 × 10¹⁵, so the JavaScript version uses `BigInt`.

````carousel

```python
calls = 0

# x^n % d for a huge n: halve the exponent, and keep every number below d
# by taking % d after each multiplication.
def power_mod(x, n, d):
    global calls
    calls += 1
    if n == 0:
        return 1 % d
    half = power_mod(x, n // 2, d)
    result = half * half % d
    if n % 2 == 1:
        result = result * x % d
    return result

D = 1_000_000_007

# Check against the slow way, one factor at a time, for n = 1,000,000.
slow = 1
for _ in range(1_000_000):
    slow = slow * 2 % D

for n in [10, 1_000_000, 10 ** 18]:
    calls = 0
    answer = power_mod(2, n, D)
    print(f"2^{n} mod {D} = {answer}  ({calls} calls)")
    if n == 1_000_000:
        assert answer == slow

print("a modulus of 1:", power_mod(7, 0, 1), power_mod(7, 5, 1))
```

```text
2^10 mod 1000000007 = 1024  (5 calls)
2^1000000 mod 1000000007 = 235042059  (21 calls)
2^1000000000000000000 mod 1000000007 = 719476260  (61 calls)
a modulus of 1: 0 0
```

<!-- slide -->

```javascript
let calls = 0;

// x^n % d for a huge n: halve the exponent, and keep every number below d
// by taking % d after each multiplication. (BigInt: a product of two
// numbers near 10^9 is too big for an ordinary number.)
function powerMod(x, n, d) {
  calls += 1;
  if (n === 0n) return 1n % d;
  const half = powerMod(x, n / 2n, d);
  let result = (half * half) % d;
  if (n % 2n === 1n) result = (result * x) % d;
  return result;
}

const D = 1_000_000_007n;

// Check against the slow way, one factor at a time, for n = 1,000,000.
let slow = 1n;
for (let i = 0; i < 1_000_000; i++) slow = (slow * 2n) % D;

for (const n of [10n, 1_000_000n, 10n ** 18n]) {
  calls = 0;
  const answer = powerMod(2n, n, D);
  console.log(`2^${n} mod ${D} = ${answer}  (${calls} calls)`);
  if (n === 1_000_000n && answer !== slow) throw new Error("wrong answer");
}

const mod1 = [powerMod(7n, 0n, 1n), powerMod(7n, 5n, 1n)];
console.log("a modulus of 1:", mod1.join(" "));
```

```text
2^10 mod 1000000007 = 1024  (5 calls)
2^1000000 mod 1000000007 = 235042059  (21 calls)
2^1000000000000000000 mod 1000000007 = 719476260  (61 calls)
a modulus of 1: 0 0
```

````

The program checks the 21 calls for n = 1,000,000 against the slow way, one factor at a time, and then does n = 10¹⁸ in 61 calls: 60 halvings (10¹⁸ has 60 bits) and the base case. The answer 719,476,260 is the same as Python's built-in `pow(2, 10**18, 1_000_000_007)`, which the Python documentation says is "computed more efficiently than `pow(base, exp) % mod`". The built-in is what to use in real code; the recursion is what to write in an interview, and what is behind it. Cryptography uses the same idea: Wikipedia says computing powers in the integers modulo q is useful in cryptography.

Two details of the base case. `power_mod(x, 0, d)` returns `1 % d`, and not 1, because with d = 1 every number is 0 modulo 1, and the program prints 0 for both calls in its last line.

## The kth symbol: read a row from its parent

Here is a grammar. Row 1 is `0`. To get the next row, replace every `0` by `01` and every `1` by `10`:

| Row | Symbols |
|---|---|
| 1 | `0` |
| 2 | `01` |
| 3 | `0110` |
| 4 | `01101001` |
| 5 | `0110100110010110` |

Row n has 2ⁿ⁻¹ symbols, so row 30 has 536,870,912 of them. The question is: **what is the kth symbol of row n?** Building row 30 to read one symbol is out of the question, but there is no need. Every symbol of a row has two children in the row below it: the symbol at place p has its children at places 2p − 1 and 2p. Turn that around: **place k of a row came from place (k + 1) // 2 of the row above.** An odd place is the first child, and has the parent's symbol (0 became 01: the first child is 0); an even place is the second child, and has the other symbol.

```mermaid
flowchart TD
  R1["row 1: 0"] --> R2a["row 2, place 1: 0"]
  R1 --> R2b["row 2, place 2: 1"]
  R2a --> R3a["row 3, place 1: 0"]
  R2a --> R3b["row 3, place 2: 1"]
  R2b --> R3c["row 3, place 3: 1"]
  R2b --> R3d["row 3, place 4: 0"]
```

Figure: every symbol has two children. Place 4 of row 3 is the second child of place 2 of row 2, so it is the other symbol than its parent 1, which is 0.

So the recursion goes **up** one row at a time. The base case is row 1, which is `0`. Any other call asks its parent, and then keeps the parent's symbol if its own place is odd, and flips it if its place is even. The recursion is n calls deep, the work in each call is a few steps, and no row is ever built.

<!-- play: kth-path -->

````carousel

```python
# Row 1 is "0". In every next row each 0 becomes 01 and each 1 becomes 10.
# Building the rows is the slow way: row n has 2^(n-1) symbols.
def row(n):
    text = "0"
    for _ in range(n - 1):
        text = "".join("01" if c == "0" else "10" for c in text)
    return text

for n in range(1, 6):
    print("row", n, row(n))

calls = 0

# The kth symbol (places count from 1) of row n, without building the row.
# Place k of a row came from place (k + 1) // 2 of the row above: an odd
# place is the first child (same symbol), an even place is the second
# child (the other symbol).
def kth_symbol(n, k):
    global calls
    calls += 1
    if n == 1:
        return 0
    parent = kth_symbol(n - 1, (k + 1) // 2)
    if k % 2 == 1:
        return parent
    return 1 - parent

# Check every place of rows 1 to 12 against the rows themselves.
for n in range(1, 13):
    text = row(n)
    for k in range(1, len(text) + 1):
        assert kth_symbol(n, k) == int(text[k - 1])
print("rows 1 to 12 agree, place by place")

calls = 0
answer = kth_symbol(30, 1_000_000)
print("row 30, place 1,000,000:", answer, f"({calls} calls)")
print("row 30 has", 2 ** 29, "symbols")

# A shortcut: the symbol is the number of 1 bits in k - 1, odd or even.
for n in range(1, 13):
    for k in range(1, 2 ** (n - 1) + 1):
        assert kth_symbol(n, k) == bin(k - 1).count("1") % 2
print("it is also the parity of the 1 bits in k - 1")
```

```text
row 1 0
row 2 01
row 3 0110
row 4 01101001
row 5 0110100110010110
rows 1 to 12 agree, place by place
row 30, place 1,000,000: 0 (30 calls)
row 30 has 536870912 symbols
it is also the parity of the 1 bits in k - 1
```

<!-- slide -->

```javascript
// Row 1 is "0". In every next row each 0 becomes 01 and each 1 becomes 10.
// Building the rows is the slow way: row n has 2^(n-1) symbols.
function row(n) {
  let text = "0";
  for (let i = 1; i < n; i++) {
    text = [...text].map((c) => (c === "0" ? "01" : "10")).join("");
  }
  return text;
}

for (let n = 1; n <= 5; n++) console.log("row", n, row(n));

let calls = 0;

// The kth symbol (places count from 1) of row n, without building the row.
// Place k of a row came from place (k + 1) // 2 of the row above: an odd
// place is the first child (same symbol), an even place is the second
// child (the other symbol).
function kthSymbol(n, k) {
  calls += 1;
  if (n === 1) return 0;
  const parent = kthSymbol(n - 1, Math.floor((k + 1) / 2));
  if (k % 2 === 1) return parent;
  return 1 - parent;
}

// Check every place of rows 1 to 12 against the rows themselves.
for (let n = 1; n <= 12; n++) {
  const text = row(n);
  for (let k = 1; k <= text.length; k++) {
    const want = Number(text[k - 1]);
    if (kthSymbol(n, k) !== want) throw new Error("wrong symbol");
  }
}
console.log("rows 1 to 12 agree, place by place");

calls = 0;
const answer = kthSymbol(30, 1000000);
console.log("row 30, place 1,000,000:", answer, `(${calls} calls)`);
console.log("row 30 has", 2 ** 29, "symbols");

// A shortcut: the symbol is the number of 1 bits in k - 1, odd or even.
const ones = (m) => m.toString(2).split("1").length - 1;
for (let n = 1; n <= 12; n++) {
  for (let k = 1; k <= 2 ** (n - 1); k++) {
    const parity = ones(k - 1) % 2;
    if (kthSymbol(n, k) !== parity) throw new Error("not the parity");
  }
}
console.log("it is also the parity of the 1 bits in k - 1");
```

```text
row 1 0
row 2 01
row 3 0110
row 4 01101001
row 5 0110100110010110
rows 1 to 12 agree, place by place
row 30, place 1,000,000: 0 (30 calls)
row 30 has 536870912 symbols
it is also the parity of the 1 bits in k - 1
```

````

The program checks the recursion against the real rows for every place of rows 1 to 12, and then answers a question about row 30 in 30 calls. The last lines show a shortcut. The Thue–Morse sequence of Wikipedia is this grammar, and its article says an element is 1 if the number of ones in the binary expansion of its index is odd, counting the index from 0. The index of place k is k − 1, which is the program's check. The shortcut works because going to the parent halves k: that is dropping the last bit of k − 1, and the symbol flips when the dropped bit is 1.

This is a pattern worth recognising: a structure is **defined by a rule that grows it**, and a question about one place can be answered by asking about its parent, not by growing the whole structure. A text that is expanded by a rule again and again can be questioned the same way, without ever being written out.

## Chains that end: the magic number

Not every recursion calls itself on `n - 1`. The call can be on any value that is closer to the base case. A number is **magic** here if adding its digits, then the digits of the result, and so on until one digit is left, gives 1. The base case is a number of one digit, which is magic only if it is 1, and the recursive case is `is_magic(digit_sum(n))`, with the digit sum from the last lecture.

````carousel

```python
# The sum of the digits of n, as in the last lecture.
def digit_sum(n):
    if n < 10:
        return n
    return n % 10 + digit_sum(n // 10)

# "Magic": add the digits again and again until one digit is left; the
# number is magic if that digit is 1. The chain is printed as it goes.
def is_magic(n):
    if n < 10:
        print("  one digit left:", n)
        return n == 1
    smaller = digit_sum(n)
    print(" ", n, "->", smaller)
    return is_magic(smaller)

for n in [83557, 99, 10, 1729]:
    print(n, "is magic" if is_magic(n) else "is not magic")

# How deep does it go? Count the steps with a loop, so nothing is printed.
def steps(n):
    count = 0
    while n >= 10:
        n = digit_sum(n)
        count += 1
    return count

most = max(steps(n) for n in range(1, 100_000))
print("most steps for any n below 100,000:", most)
print("steps for 999,999,999,999,999:", steps(10 ** 15 - 1))

# The answer depends only on n % 9: a number is magic when n % 9 is 1.
for n in range(1, 100_000):
    m = n
    while m >= 10:
        m = digit_sum(m)
    assert (m == 1) == (n % 9 == 1)
print("magic exactly when n % 9 == 1, checked for 1 to 99,999")
```

```text
  83557 -> 28
  28 -> 10
  10 -> 1
  one digit left: 1
83557 is magic
  99 -> 18
  18 -> 9
  one digit left: 9
99 is not magic
  10 -> 1
  one digit left: 1
10 is magic
  1729 -> 19
  19 -> 10
  10 -> 1
  one digit left: 1
1729 is magic
most steps for any n below 100,000: 3
steps for 999,999,999,999,999: 2
magic exactly when n % 9 == 1, checked for 1 to 99,999
```

<!-- slide -->

```javascript
// The sum of the digits of n, as in the last lecture.
function digitSum(n) {
  if (n < 10) return n;
  return (n % 10) + digitSum(Math.floor(n / 10));
}

// "Magic": add the digits again and again until one digit is left; the
// number is magic if that digit is 1. The chain is printed as it goes.
function isMagic(n) {
  if (n < 10) {
    console.log("  one digit left:", n);
    return n === 1;
  }
  const smaller = digitSum(n);
  console.log(" ", n, "->", smaller);
  return isMagic(smaller);
}

for (const n of [83557, 99, 10, 1729]) {
  console.log(n, isMagic(n) ? "is magic" : "is not magic");
}

// How deep does it go? Count the steps with a loop, so nothing is printed.
function steps(n) {
  let count = 0;
  while (n >= 10) {
    n = digitSum(n);
    count += 1;
  }
  return count;
}

let most = 0;
for (let n = 1; n < 100000; n++) most = Math.max(most, steps(n));
console.log("most steps for any n below 100,000:", most);
console.log("steps for 999,999,999,999,999:", steps(10 ** 15 - 1));

// The answer depends only on n % 9: a number is magic when n % 9 is 1.
for (let n = 1; n < 100000; n++) {
  let m = n;
  while (m >= 10) m = digitSum(m);
  if ((m === 1) !== (n % 9 === 1)) throw new Error("not n % 9");
}
console.log("magic exactly when n % 9 == 1, checked for 1 to 99,999");
```

```text
  83557 -> 28
  28 -> 10
  10 -> 1
  one digit left: 1
83557 is magic
  99 -> 18
  18 -> 9
  one digit left: 9
99 is not magic
  10 -> 1
  one digit left: 1
10 is magic
  1729 -> 19
  19 -> 10
  10 -> 1
  one digit left: 1
1729 is magic
most steps for any n below 100,000: 3
steps for 999,999,999,999,999: 2
magic exactly when n % 9 == 1, checked for 1 to 99,999
```

````

The chain for 83557 is 28, then 10, then 1: magic. The chain for 99 ends in 9. The call goes down quickly because the digit sum of a number is tiny next to the number: the program's loop found at most 3 steps for every n below 100,000, and 999,999,999,999,999 needs 2. A recursion that shrinks its input this fast is nowhere near the stack limit, and that is a property to check, not to assume.

The last lines show that the whole chain can be skipped: a number is magic exactly when `n % 9 == 1`. Wikipedia's article on the digital root, which is this single digit, gives `1 + ((n − 1) mod 9)` for n > 0, because a number and the sum of its digits leave the same remainder when divided by 9. The program does not take that on trust: it checks every n from 1 to 99,999. In an interview, give the recursion first, and then the formula, with the reason.

## Building a list on the way back: the Gray code

A **Gray code** of n bits lists all 2ⁿ numbers of n bits so that each number differs from the one before in exactly one bit. Wikipedia describes the way to make it recursively: take the list for n − 1 bits, reflect it, and give the original entries a leading 0 and the reflected entries a leading 1. In numbers, the new top bit is 2ⁿ⁻¹, so the code for n bits is **the code for n − 1 bits, followed by the same list backwards with 2ⁿ⁻¹ added to each number.** The base case is 0 bits, which has one number: 0.

<!-- play: gray-reflect -->

````carousel

```python
# The Gray code of n bits: all 2^n numbers of n bits, each one differing
# from the one before in exactly one bit. Build it from the code of n - 1
# bits: that list, then the same list backwards with the new top bit set.
def gray(n):
    if n == 0:
        return [0]
    smaller = gray(n - 1)
    top = 2 ** (n - 1)
    return smaller + [top + x for x in reversed(smaller)]

for n in range(1, 4):
    print(n, [format(x, "0" + str(n) + "b") for x in gray(n)])

# Check: no number repeats, and each step changes exactly one bit.
for n in range(1, 11):
    code = gray(n)
    assert len(code) == 2 ** n and len(set(code)) == 2 ** n
    for a, b in zip(code, code[1:]):
        assert bin(a ^ b).count("1") == 1
print("n = 1 to 10: right length, no repeats, one bit changes per step")

# Each number is also i XOR (i shifted right by one).
assert gray(10) == [i ^ (i >> 1) for i in range(2 ** 10)]
print("the same as i ^ (i >> 1) for n = 10")
```

```text
1 ['0', '1']
2 ['00', '01', '11', '10']
3 ['000', '001', '011', '010', '110', '111', '101', '100']
n = 1 to 10: right length, no repeats, one bit changes per step
the same as i ^ (i >> 1) for n = 10
```

<!-- slide -->

```javascript
// The Gray code of n bits: all 2^n numbers of n bits, each one differing
// from the one before in exactly one bit. Build it from the code of n - 1
// bits: that list, then the same list backwards with the new top bit set.
function gray(n) {
  if (n === 0) return [0];
  const smaller = gray(n - 1);
  const top = 2 ** (n - 1);
  return smaller.concat([...smaller].reverse().map((x) => top + x));
}

const bits = (x, n) => x.toString(2).padStart(n, "0");
for (let n = 1; n <= 3; n++) {
  const shown = gray(n).map((x) => `'${bits(x, n)}'`);
  console.log(n, `[${shown.join(", ")}]`);
}

// Check: no number repeats, and each step changes exactly one bit.
const ones = (x) => x.toString(2).split("1").length - 1;
for (let n = 1; n <= 10; n++) {
  const code = gray(n);
  const size = 2 ** n;
  const distinct = new Set(code).size;
  if (code.length !== size || distinct !== size) throw new Error("size");
  for (let i = 1; i < code.length; i++) {
    if (ones(code[i - 1] ^ code[i]) !== 1) throw new Error("not one bit");
  }
}
console.log(
  "n = 1 to 10: right length, no repeats, one bit changes per step"
);

// Each number is also i XOR (i shifted right by one).
const direct = Array.from({ length: 2 ** 10 }, (_, i) => i ^ (i >> 1));
if (gray(10).join() !== direct.join()) throw new Error("not i ^ (i >> 1)");
console.log("the same as i ^ (i >> 1) for n = 10");
```

```text
1 ['0', '1']
2 ['00', '01', '11', '10']
3 ['000', '001', '011', '010', '110', '111', '101', '100']
n = 1 to 10: right length, no repeats, one bit changes per step
the same as i ^ (i >> 1) for n = 10
```

````

Why does it work? Inside the first half, neighbours differ by one bit because they do in the smaller code. Inside the second half, the neighbours are the same pairs in the opposite order with the same top bit added, so they differ by one bit too. At the seam, the last number of the first half is `x` and the first of the second half is `x` again with the top bit set: one bit. The reflection is what makes the seam work, and a plain copy (`smaller + [top + x for x in smaller]`) would jump from the last entry to the first one, which can differ in many bits.

The last lines of the program show that the recursion is not the only way: the number at place i is `i ^ (i >> 1)`, which Wikipedia gives as the conversion from binary to Gray code, and the program checks it for n = 10. Gray codes are used where a value must change one bit at a time, for example in linear and rotary position encoders, where neighbouring positions have codes that differ in one bit. The list is the one a problem like this asks for: it starts at 0, and the order is the reflected one, because there are many orders that fit the rule.

## Counting the cost of a recursion

A recursion is a program like any other, and its cost is counted the same way: the **time** is the number of calls times the work inside each call, and the **memory** is the depth (the calls waiting at once) plus whatever the calls hold. Drawing the tree of calls turns this into counting: the number of calls is the number of boxes, the depth is the height of the tree, and the work is what is written in each box.

The program below runs six small recursions with one counter each, so that the table is measured. Four count calls; "slices" counts the items copied by slicing; "merge shape" counts the items touched when two halves are joined, which is what merge sort does after it sorts the halves.

````carousel

```python
count = 0

# Six shapes of recursion. Each one adds 1 to `count` for what it costs,
# so the table below is measured, not worked out on paper.

# 1. one call on n - 1: count the calls
def peel(n):
    global count
    count += 1
    if n > 0:
        peel(n - 1)

# 2. one call on n // 2: count the calls
def halve(n):
    global count
    count += 1
    if n > 0:
        halve(n // 2)

# 3. two calls on the two halves: count the calls
def two_halves(n):
    global count
    count += 1
    if n > 1:
        two_halves(n // 2)
        two_halves(n - n // 2)

# 4. two calls on n - 1: count the calls
def two_peels(n):
    global count
    count += 1
    if n > 0:
        two_peels(n - 1)
        two_peels(n - 1)

# 5. one call on n - 1 that copies the rest of a list: count items copied
def slices(items):
    global count
    if items:
        rest = items[1:]
        count += len(rest)
        slices(rest)

# 6. two calls on the halves, and n items touched to join the answers
# (the shape of merge sort): count items touched
def merge_shape(n):
    global count
    if n > 1:
        merge_shape(n // 2)
        merge_shape(n - n // 2)
        count += n

def measure(fn, arg):
    global count
    count = 0
    fn(arg)
    return count

print("   n   peel  halve  two halves  two peels  slices  merge shape")
for n in [4, 8, 12, 16]:
    cells = [
        measure(peel, n), measure(halve, n), measure(two_halves, n),
        measure(two_peels, n), measure(slices, list(range(n))),
        measure(merge_shape, n),
    ]
    widths = [4, 6, 6, 11, 10, 7, 12]
    print("".join(str(v).rjust(w) for v, w in zip([n] + cells, widths)))
```

```text
   n   peel  halve  two halves  two peels  slices  merge shape
   4     5     4          7        31      6           8
   8     9     5         15       511     28          24
  12    13     5         23      8191     66          44
  16    17     6         31    131071    120          64
```

<!-- slide -->

```javascript
let count = 0;

// Six shapes of recursion. Each one adds 1 to `count` for what it costs,
// so the table below is measured, not worked out on paper.

// 1. one call on n - 1: count the calls
function peel(n) {
  count += 1;
  if (n > 0) peel(n - 1);
}

// 2. one call on n // 2: count the calls
function halve(n) {
  count += 1;
  if (n > 0) halve(Math.floor(n / 2));
}

// 3. two calls on the two halves: count the calls
function twoHalves(n) {
  count += 1;
  if (n > 1) {
    twoHalves(Math.floor(n / 2));
    twoHalves(n - Math.floor(n / 2));
  }
}

// 4. two calls on n - 1: count the calls
function twoPeels(n) {
  count += 1;
  if (n > 0) {
    twoPeels(n - 1);
    twoPeels(n - 1);
  }
}

// 5. one call on n - 1 that copies the rest of a list: count items copied
function slices(items) {
  if (items.length > 0) {
    const rest = items.slice(1);
    count += rest.length;
    slices(rest);
  }
}

// 6. two calls on the halves, and n items touched to join the answers
// (the shape of merge sort): count items touched
function mergeShape(n) {
  if (n > 1) {
    mergeShape(Math.floor(n / 2));
    mergeShape(n - Math.floor(n / 2));
    count += n;
  }
}

function measure(fn, arg) {
  count = 0;
  fn(arg);
  return count;
}

console.log(
  "   n   peel  halve  two halves  two peels  slices  merge shape"
);
for (const n of [4, 8, 12, 16]) {
  const list = Array.from({ length: n }, (_, k) => k);
  const cells = [
    measure(peel, n), measure(halve, n), measure(twoHalves, n),
    measure(twoPeels, n), measure(slices, list), measure(mergeShape, n),
  ];
  const widths = [4, 6, 6, 11, 10, 7, 12];
  const line = [n, ...cells].map((v, i) => String(v).padStart(widths[i]));
  console.log(line.join(""));
}
```

```text
   n   peel  halve  two halves  two peels  slices  merge shape
   4     5     4          7        31      6           8
   8     9     5         15       511     28          24
  12    13     5         23      8191     66          44
  16    17     6         31    131071    120          64
```

````

Read the table down a column. For n = 16:

| Shape | What a call does | Calls (or work) | Grows as |
|---|---|---|---|
| peel | one call on n − 1 | 17 = n + 1 | n |
| halve | one call on n / 2 | 6 | log n |
| two halves | two calls on n / 2 | 31 = 2n − 1 | n |
| two peels | two calls on n − 1 | 131,071 = 2ⁿ⁺¹ − 1 | 2ⁿ |
| slices | one call on n − 1, copying the rest | 120 = n(n − 1) / 2 | n² |
| merge shape | two calls on n / 2, n items touched to join | 64 = n log₂ n | n log n |

Three habits make this quick:

1. **Count the boxes, not the lines.** A function with one call on n − 1 has n boxes; with two calls on n − 1 it has about 2ⁿ. The number of recursive calls in the code and the way the input shrinks tell you which row of the table you are in.
2. **Multiply by the work in a box.** A box that does one addition costs 1; a box that copies the rest of the list costs n. That is the difference between the "peel" and the "slices" columns, which both make n calls.
3. **Time and depth are different numbers.** "Two peels" makes 131,071 calls for n = 16, but only 17 are ever waiting, so its memory is small and its time is enormous. A recursion can be too slow without being deep, and too deep without being slow.

The rules behind the table are called **recurrence relations**, and the next lecture, [Recursion 3](../08-recursion-3/README.md), takes them on properly, with recursion trees. For now the habit is the measuring: run the recursion with a counter, and look for the row it fits. Wikipedia's article on the master theorem gives the same results for the halving shapes: binary search, which makes one call on half the input, is O(log n), and merge sort, which makes two calls and does O(n) work to join them, is O(n log n).

## Which shape?

| The problem says | Think |
|---|---|
| "the answer for a list is its first item combined with the answer for the rest" | peel, with a position `i`, and a loop if the list can be long |
| "the answer is the combination of the answers for two halves" | cut in half: depth log n, one call per item |
| "an exponent or a count that can be 10¹⁸" | halve it; work it out once and keep it |
| "a structure grown by a rule; a question about one place" | ask the parent (or the child) of that place, not the whole structure |
| "repeat an operation on its own result until a condition holds" | recurse on the new value; check how fast it shrinks |
| "list all arrangements of n things, each a small change from the last" | build from the answer for n − 1 and extend it, here by reflecting |
| the same call appears again and again in the tree | write the answers down (Recursion 1), or find a closed form |

## A recipe, extended

Recursion 1 gave six steps: say what the function takes and returns, write the base case, write the recursive case on trust, check every call moves toward the base case, trace a small input, and count. Two things to add after this lecture:

- **Choose how the input shrinks on purpose**, and write it next to the base case: by one, by half, by a digit, or to a parent. The choice decides the depth, and sometimes the time.
- **Count with a counter before you trust it.** The numbers in this lecture were printed by programs, and the three most surprising (the 1,023 calls of the doubled half, the 19,900 items copied by slicing, the 2n − 1 calls with log n waiting) are not ones to guess.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| Recursion on a list or a text | Pass positions: `f(items, i)` or `f(lo, hi)` | `f(items[1:])`: a copy at every call, n² / 2 in all |
| Halving a power | `half = power(x, n // 2)`, then use `half` twice | `power(x, n // 2) * power(x, n // 2)`: the tree doubles, n calls again |
| A huge power | Take `% d` after every multiplication | The whole power, which has 10¹⁷ digits |
| The base case of a power | `n == 0` gives `1 % d` | A plain `1`, which is wrong when d is 1 |
| A deep recursion over a long list | Cut it in half (depth log n), or use a loop | Peeling one item at a time: 1,000 frames is Python's limit |
| Counting the cost | A counter in the code, or the table of shapes | "It looks like O(n)" |
| A question about one place of a grown structure | Go up to the parent | Build the structure and read the place |
| A recursion that chains (digit sums) | Check how fast the value shrinks | Assuming it is as deep as n |
| Building a list on the way back | Add after the call returns, reflected if the order matters | Adding before the call, which reverses the order |
| Two recursive calls | Ask whether they ask the same question | Assuming two calls cost twice one |

## Cheat sheet

| When you see | Think |
|---|---|
| "Sum, max or count over a list, by recursion" | peel with a position, or cut in half |
| xⁿ, aⁿ mod d, a very large exponent | halve the exponent, once, keep the half: about log n calls |
| The 5th, kth or 1,000,000th item of something that grows by a rule | ask the parent place: (k + 1) // 2 |
| "Keep adding the digits until one is left" | recurse on the digit sum, or use n % 9 |
| All n-bit codes, each a step from the last | the code for n − 1 bits, then reflected with a new top bit |
| A recursion that is slow | count the calls: a doubled call, a copy at every call |
| A recursion that crashes | count the depth: peeling a long list, a missing base case |
| The time of a recursion | calls × work in each call |
| The memory of a recursion | the depth, plus what the frames hold |

```mermaid
flowchart TD
  P["A recursion on a list,<br>a text or a number"] --> H{"How does the<br>input shrink?"}
  H -->|"by one"| N["n calls, n deep<br>fine for short inputs"]
  H -->|"by half, one call"| L["log n calls,<br>log n deep"]
  H -->|"by half, two calls"| T["n calls,<br>log n deep"]
  H -->|"by one, two calls"| E["2^n calls:<br>check for repeats"]
  N --> W{"Work in each call?"}
  W -->|"a copy of the rest"| Q["n² in all:<br>pass positions"]
  W -->|"a few steps"| OK["n in all"]
```

## Real-world examples

- **Fast exponentiation in cryptography.** The Wikipedia article on exponentiation by squaring says that computing powers in the integers modulo q is useful in cryptography, and that elliptic-curve cryptography uses the same idea with addition in place of multiplication, which it calls double-and-add. Halving is what keeps the size of the exponent from mattering.
- **Binary search.** One call on half the range, until one item is left: the "halve" row of the table, O(log n). It is the twenty-questions game on a sorted list.
- **Merge sort.** Two calls on halves, and a join that touches n items: the "merge shape" row, O(n log n). The master theorem article gives this as its standard example.
- **Position encoders.** A rotary or linear position sensor that reads a Gray code can only be wrong by one step when it reads between two positions, because only one bit changes at a time. Wikipedia lists position encoders, error correction and Karnaugh maps among the uses of Gray codes.
- **A built-in for exactly this.** Python's `pow(base, exp, mod)` is the modular power of this lecture, with no recursion limit to worry about.

## Practice

### 1. Count the halves

`total_halves` adds a list by cutting the range in half. How many calls does it make for 8 items, and how many are waiting at the deepest point? What about 9 items?

<details>
<summary>Answer</summary>

For 8 items: **15** calls and **4** waiting at the deepest point (the first call, then 4, 2 and 1 items). The count is 2n − 1 for any n. For 9 items: **17** calls, and **5** waiting: 9 is cut as 4 and 5, and the longest chain is 9, 5, 3, 2 and 1 items.

</details>

### 2. A power by hand

Trace `power_halve(3, 13)`. Which exponents does it call, and what does it return?

<details>
<summary>Answer</summary>

The exponents are 13, 6, 3, 1 and 0: **5 calls**. The base case gives 1; n = 1 gives 3 × 1 × 1 = 3; n = 3 gives 3 × 3 × 3 = 27; n = 6 gives 27 × 27 = 729; n = 13 gives 3 × 729 × 729 = **1,594,323**, which is 3¹³.

</details>

### 3. The doubled half

`power_twice(2, 1000)` asks for the half twice at every level. Predict its number of calls, using the printed counts for 10, 100 and 500.

<details>
<summary>Answer</summary>

The counts for 10, 100 and 500 are 31, 255 and 1,023, which are 2⁵ − 1, 2⁸ − 1 and 2¹⁰ − 1: one less than a power of 2 whose exponent is the number of calls on one chain (5, 8 and 10). For 1,000 the chain is 11 calls long (1,000 has 10 bits), so the count is 2¹¹ − 1 = **2,047**, about twice the exponent. The program prints 2,047 too. With the half kept in a variable the same power takes 11 calls.

</details>

### 4. The kth symbol

What is the 6th symbol of row 4? Trace it up the rows, and check it with the table.

<details>
<summary>Answer</summary>

Place 6 of row 4 has the parent at place (6 + 1) // 2 = 3 of row 3, whose parent is place (3 + 1) // 2 = 2 of row 2, whose parent is place 1 of row 1, which is **0**. Coming back down: place 2 of row 2 is even, so the symbol flips to 1; place 3 of row 3 is odd, so it stays 1; place 6 of row 4 is even, so it flips to **0**. Row 4 is `01101001`, and its 6th symbol is 0.

</details>

### 5. Is it magic?

Is 9875 a magic number? Write the chain.

<details>
<summary>Answer</summary>

9 + 8 + 7 + 5 = 29, then 2 + 9 = 11, then 1 + 1 = 2. The chain is 9875, 29, 11, 2: three steps, ending in 2, so it is **not magic**. The shortcut agrees: 9875 % 9 is 2, and a number is magic only when the remainder is 1.

</details>

### 6. The next half of a Gray code

The 3-bit Gray code is 0, 1, 3, 2, 6, 7, 5, 4. Write the second half of the 4-bit code, as numbers, without writing the first half.

<details>
<summary>Answer</summary>

Reflect the 3-bit code, which gives 4, 5, 7, 6, 2, 3, 1, 0, and add 2³ = 8 to each: **12, 13, 15, 14, 10, 11, 9, 8**. In binary these are 1100, 1101, 1111, 1110, 1010, 1011, 1001 and 1000. Each differs from its neighbour in one bit, and 1100 differs from the last of the first half, 0100, only in the top bit.

</details>

### 7. What does slicing cost?

A recursion sums 100 items by slicing off the first item at each call. How many items are copied in all? What would it be for 200?

<details>
<summary>Answer</summary>

The slices have 99, 98, …, 1 and 0 items: 99 × 100 / 2 = **4,950** items. For 200 items it is 199 × 200 / 2 = **19,900**, which the example printed. Doubling the list made the copying four times as large, which is what n² means.

</details>

## Project: a cost lab

1. Take the six functions of the last example and add two more shapes of your own, for instance a recursion with three calls on n / 3 and one that touches n² items at each call. Print the table for n = 3, 9, 27, 81 and say which row of the cheat sheet each one is.
2. Write `power_halve` with a counter that counts multiplications and not calls. Compare it with `n − 1` for n = 10, 100 and 1,000. How many multiplications does n = 10¹⁸ need, and how does that change if the odd case is written as `x * half * half`, or as one multiplication by `x` and then `half * half`?
3. Write the kth symbol of the grammar as a recursion, as a loop that climbs from place k up to row 1, and as the parity of the ones in k − 1. Check that all three agree for every place of rows 1 to 15.
4. Write the Gray code in three ways: the reflecting recursion, `i ^ (i >> 1)`, and a loop that flips the one bit that has to change at each step (the bit at the position of the lowest set bit of i). Check that all three give the same list for n up to 12.
5. Write `is_magic` with the recursion, with a loop and with `n % 9 == 1`, and check them on 200,000 random numbers, including 0 and numbers of 30 digits.
6. A challenge: the Fibonacci numbers can be found with the halving idea. Look for "fast doubling" or for the matrix form of Fibonacci, write it, and count the calls for n = 10⁶, using Python's integers.

## Interview questions

> [!interview] "How would you compute xⁿ efficiently?"
> Halve the exponent: for even n, xⁿ is the square of xⁿ/²; for odd n, it is x times the square of x⁽ⁿ⁻¹⁾/². The half is worked out once, so the recursion is one call on half the size: about log₂ n calls, against n for multiplying one factor at a time. For a huge exponent the question asks for the answer modulo d, so every product is reduced with `% d`, and Python's `pow(x, n, d)` does the same. The trap to name is calling the function twice for the half, which brings the cost back to about n.

> [!interview] "Why is recursion on slices slow, and what do you do?"
> Each slice copies the rest of the list, so a recursion that takes `items[1:]` at every call copies n − 1, then n − 2, and so on: n(n − 1) / 2 items, which is O(n²) for a job that is O(n). Pass the positions `lo` and `hi` (or one index) down the calls and keep the list where it is. The call stack is the other cost, and it does not change: one frame for each call that is waiting.

> [!interview] "What are the time and the space of a recursive function?"
> The time is the number of calls times the work in each call. The number of calls comes from the tree of calls: one call on n − 1 is n, one on n / 2 is log n, two on n / 2 is n, two on n − 1 is 2ⁿ. The space is the depth of the tree, since only the calls on one path wait at once, plus anything each frame holds. The two can differ a lot: two calls on n − 1 take 2ⁿ time and O(n) space.

> [!interview] "Find the kth symbol in row n of the grammar 0 → 01, 1 → 10, starting from row 1 = 0."
> Do not build the row, which has 2ⁿ⁻¹ symbols. Place k came from place (k + 1) // 2 of the row above, and it is the same symbol if k is odd and the other one if k is even. So `kth(n, k)` is 0 for n = 1, and otherwise asks `kth(n − 1, (k + 1) // 2)` and flips it for an even k. It takes n calls and O(n) stack. A shortcut: the answer is the parity of the number of 1 bits in k − 1.

> [!interview] "Generate the n-bit Gray code."
> Recursively: the code for 0 bits is `[0]`; the code for n bits is the code for n − 1 bits, followed by the same list reversed with 2ⁿ⁻¹ added to each number. The reflection makes the seam between the halves differ in one bit, the new top bit. It has 2ⁿ numbers and takes O(2ⁿ) time. Or without recursion, the number at place i is `i ^ (i >> 1)`.

## Quiz

1. How many calls does `total_halves` make for 8 items, and how many are waiting at the deepest point?
   - A) 8 calls, and 8 waiting
   - B) 15 calls, and 4 waiting
   - C) 9 calls, and 9 waiting
   - D) 7 calls, and 3 waiting
2. `power_halve(2, 20)` calls itself with the exponents 20, 10, 5, 2, 1 and 0. How many calls does it make?
   - A) 21
   - B) 6
   - C) 5
   - D) 10
3. A power function halves the exponent but asks for the half twice at every level. For an exponent n, about how many calls does it make?
   - A) about log n
   - B) about n
   - C) about n²
   - D) about 2ⁿ
4. In the grammar of this lecture, what is the 6th symbol of row 4 (`01101001`), found without building the row?
   - A) 0
   - B) 1
   - C) It cannot be known without building the row
   - D) 6
5. Which of these numbers is magic: its digits added again and again end in 1?
   - A) 99
   - B) 45
   - C) 28
   - D) 36
6. A recursion sums 100 items by taking `items[1:]` at each call. How many items are copied in all?
   - A) 100
   - B) 4,950
   - C) 10,000
   - D) 99

<details>
<summary>Show Answer Key</summary>

1. **B**: 2n − 1 = 15 calls, and the depth is 4: the first call, then ranges of 4, 2 and 1 items.
2. **B**: six calls, one for each of the exponents 20, 10, 5, 2, 1 and 0. Peeling would take 21.
3. **B**: two calls on half the size make a call for every item, about 2n in all (1,023 for n = 500). Keep the half in a variable and it is about log n.
4. **A**: place 6 has the parent place 3 of row 3, whose parent is place 2 of row 2, whose parent is place 1 of row 1 (0). Even, odd, even: flip, keep, flip gives 0. Row 4 is 01101001, and its 6th symbol is 0.
5. **C**: 28 gives 10, which gives 1. 99 gives 18, then 9; 45 gives 9; 36 gives 9. A magic number leaves remainder 1 when divided by 9, and 28 % 9 is 1.
6. **B**: the slices have 99, 98, …, 0 items: 99 × 100 / 2 = 4,950.

</details>

For more practice, take the full quiz set [Recursion on lists, powers and counting calls](/practice/quiz/recursion-on-lists-powers-and-counting-calls/) (16 questions).

## Glossary

- **Peeling:** shrinking a list or a text by one item at each call: the item at the front, and a call on the rest. n + 1 calls for n items, n + 1 deep.
- **Halving:** shrinking by cutting in half, either a list into two halves or an exponent or a range to half its size. About log₂ n levels.
- **Depth:** the number of calls waiting at once at the deepest point. It is the memory of the call stack, and the limit that a recursion hits first.
- **Tree of calls:** the calls of a recursion drawn with each call joined to the calls it made. Its boxes are the calls, its height is the depth, and the work in the boxes is the time.
- **Binary exponentiation (exponentiation by squaring):** computing xⁿ by squaring xⁿ/² and, for an odd n, multiplying by x once more. About log₂ n steps.
- **Modular exponentiation:** xⁿ modulo d, found by taking the remainder after every multiplication so that no number grows beyond d².
- **Parent (in a grammar):** the symbol of the row above from which a symbol was made. In the kth symbol grammar, place k has its parent at place (k + 1) // 2.
- **Digital root:** the single digit left when the digits of a number are added again and again. For n > 0 it is `1 + ((n − 1) mod 9)`.
- **Gray code:** the numbers of n bits in an order in which each number differs from the one before in exactly one bit. The reflected binary code is built by writing the code for n − 1 bits, then the same list backwards with a new top bit set.
- **Reflect:** write a list in reverse order; used to make the seam of a Gray code differ in one bit.
- **Recurrence relation:** a rule that gives the cost of a recursion for an input in terms of its cost for smaller inputs, such as T(n) = T(n / 2) + 1. The next lecture solves them.

## Practice problems for this lecture

The problem map sets 5 coding problems for this lecture's day. One is already on the site, from the last lecture; the other four are new, easiest first:

| Problem | Level | |
|---|---|---|
| Sum of Digits!: the sum of the digits of a number | Beginner | [Solve it now](/practice/code/sum-of-digits/) |
| Is magic?: add the digits until one is left; is it 1? | Beginner | [Solve it now](/practice/code/is-magic/) |
| Implement Power Function: x to the power n, modulo d | Beginner | [Solve it now](/practice/code/implement-power-function/) |
| Kth Symbol: the kth symbol in row n of the grammar | Intermediate | [Solve it now](/practice/code/kth-symbol/) |
| Gray Code: the Gray code for n bits | Intermediate | [Solve it now](/practice/code/gray-code/) |

Each problem says to use recursion, but a judge cannot tell a recursion from a loop, so the tests check the answers only. Write the recursion first, then the other way, and compare. For a practice quiz on the counting of calls and the shapes of recursion, take [Recursion on lists, powers and counting calls](/practice/quiz/recursion-on-lists-powers-and-counting-calls/) (16 questions). Related problems already on the site use the same moves: [Fast Power](/practice/code/fast-power/), [Power of Two](/practice/code/power-of-two/) and [Last Digit of a Power](/practice/code/last-digit-of-a-power/).

## Go deeper on the site

- [Recursion 1](../06-recursion-1/README.md): the base case, the recursive case, the call stack and the Fibonacci tree
- [Recursion 3](../08-recursion-3/README.md): Tower of Hanoi, recurrence relations and recursion trees, the next lecture
- [Strings](../05-strings/README.md): positions, slices and what a slice costs
- [Number Systems and Bit Manipulation](../../02-problem-solving-foundations-1/02-number-systems-and-bit-manipulation/README.md): binary, and the bits behind the Gray code and the parity of the kth symbol
- [Time Complexity 2](../../02-problem-solving-foundations-1/05-time-complexity-2/README.md): the call stack as memory
- The [problem map](/practice/problem-map/#lecture-23): this lecture's place in the program

## Further reading & sources

- [Exponentiation by squaring](https://en.wikipedia.org/wiki/Exponentiation_by_squaring) (Wikipedia) - the even and odd cases, ⌊log₂ n⌋ squarings against n − 1 multiplications for the trivial method, and its use for modular exponentiation in cryptography.
- [Built-in functions: pow](https://docs.python.org/3/library/functions.html#pow) (Python documentation) - the three-argument form, "computed more efficiently than `pow(base, exp) % mod`".
- [Thue–Morse sequence](https://en.wikipedia.org/wiki/Thue%E2%80%93Morse_sequence) (Wikipedia) - the sequence made by replacing every 0 by 01 and every 1 by 10, its first terms 0, 01, 0110, 01101001, and the rule that an element is the parity of the ones in its binary index, counted from 0.
- [Digital root](https://en.wikipedia.org/wiki/Digital_root) (Wikipedia) - repeated digit sums, the value modulo 9, and the closed form `1 + ((n − 1) mod 9)`.
- [Gray code](https://en.wikipedia.org/wiki/Gray_code) (Wikipedia) - the reflect-and-prefix construction, `num ^ (num >> 1)`, and the uses in position encoders, error correction and Karnaugh maps.
- [Master theorem (analysis of algorithms)](https://en.wikipedia.org/wiki/Master_theorem_(analysis_of_algorithms)) (Wikipedia) - recurrences of the form T(n) = a T(n / b) + f(n), with binary search (O(log n)) and merge sort (O(n log n)) as examples; the next lecture builds the ideas it needs.

## Next

Previous: [Recursion 1](../06-recursion-1/README.md) · Next: [Recursion 3](../08-recursion-3/README.md) · Track overview: [Track: Problem Solving Foundations 2](../README.md)
