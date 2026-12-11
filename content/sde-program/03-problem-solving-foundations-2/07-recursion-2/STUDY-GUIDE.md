# Recursion 2
*cutting a list or a number down by one or by half, and counting what a recursion costs*

> [!oneline] A recursion on a list, a text or a number shrinks its input by one item or by half, and that choice sets the cost: one item makes n calls that are n deep, half makes only about log n deep, and two calls on n − 1 make 2ⁿ. Pass positions, not copies; count the calls, the depth and the work in each call.

## Two ways to shrink a sequence

Recursion 1 shrank a number by one or by a digit. A list or a text can be shrunk in two ways, and they cost very different amounts.

**Peel one off.** Handle the item at position `i`, and ask the same question about the items after it. The base case is "no items left".

```pseudo
function total(items, i)
    if i equals the length of items then return 0       // base case: nothing left
    return items[i] + total(items, i + 1)
```

**Cut in half.** Handle a range of positions `lo` up to, but not including, `hi`: if it holds no item or one item, answer directly; otherwise cut it in the middle, ask about each half and combine the two answers.

```pseudo
function total_halves(items, lo, hi)
    if hi - lo is 0 then return 0
    if hi - lo is 1 then return items[lo]
    mid = (lo + hi) div 2
    return total_halves(items, lo, mid) + total_halves(items, mid, hi)
```

Both look at every item once, so they take about the same time. They differ in the **depth**, the number of calls waiting at once, which is the memory of the call stack:

| | Peel one off | Cut in half |
|---|---|---|
| Calls for n items | n + 1 | 2n − 1 |
| Calls waiting at once | n + 1 | about log₂ n + 1 |
| For 1,000 items | 1,001 calls, 1,001 deep | 1,999 calls, 11 deep |

```mermaid
flowchart TD
  A["items 0-3|call 1"]:::blue --> B["items 0-1|call 2"]:::orange
  A --> C["items 2-3|call 5"]:::orange
  B --> D["item 0|call 3"]:::green
  B --> E["item 1|call 4"]:::green
  C --> F["item 2|call 6"]:::green
  C --> G["item 3|call 7"]:::green
```
Figure: Four items make 7 calls, and at most 3 wait at once: the first call, one half, and one item of that half.

> [!worked] Eight numbers, cut in half
> The list is 3, 1, 4, 1, 5, 9, 2, 6. The first call is for all 8; its halves have 4 items each, then 2, then 1: levels of 1, 2, 4 and 8 calls, so **15 calls** (2 × 8 − 1) and at most **4 waiting** (8, 4, 2 and 1 items). The leaves are the 8 items, and the answers join on the way back: 3 + 1 = 4, 4 + 1 = 5, 5 + 9 = 14, 2 + 6 = 8, then 4 + 5 = 9 and 14 + 8 = 22, and 9 + 22 = **31**.

Cutting in half does not make a sum faster, since it still adds n − 1 times. It keeps the **memory** small, and in Python it decides whether the recursion works: a list of 1,000 items summed by peeling needs more than the default limit of 1,000 frames, and a list of a million cut in half needs 21.

## Positions, not slices

Taking the rest of a list with a slice copies it. If every call slices, the first copies n − 1 items, the second n − 2, and so on:

> 1 + 2 + … + (n − 1) = n(n − 1) / 2 items copied

A job of about n steps has become one of about n² / 2. **Pass the positions down the calls** and keep the list where it is; slice only when the list is small.

> [!worked] What a slice costs
> For 100 items the slices have 99, 98, …, 1 and 0 items: 99 × 100 / 2 = **4,950** items copied. For 200 items it is 199 × 200 / 2 = **19,900**. Doubling the list made the copying four times as large, which is what n² means.

## Building the answer on the way back

A recursion on a text returns a new text, because a text cannot be changed. Where the new piece is added decides the order.

```pseudo
function to_binary(n)
    if n < 2 then return the text of n                  // base case: one bit
    // the last bit goes after the call, so the bits come out in order
    return to_binary(n div 2) + the text of (n mod 2)
```

The last bit, `n mod 2`, is added **after** the call for `n div 2` returns, so the bits come out in order. Added before the call, they would come out reversed.

> [!worked] 13 in binary
> The calls go 13, 6, 3, 1. The call for 1 is the base case and gives "1". Then 3 mod 2 = 1 gives "11", 6 mod 2 = 0 gives "110", and 13 mod 2 = 1 gives **"1101"**. Four calls, and 8 + 4 + 0 + 1 = 13.

## The power function: halve the exponent

xⁿ is x times xⁿ⁻¹, which takes n calls. But xⁿ is also the square of xⁿᐟ² when n is even, and x times that square when n is odd:

```pseudo
function power(x, n)
    if n is 0 then return 1
    half = power(x, n div 2)                  // worked out ONCE, kept in a variable
    if n is even then return half * half
    return x * half * half
```

The exponent halves at every call, so about log₂ n calls are enough: 5 for n = 10, 10 for n = 500, and for 10¹⁸ about 60. The one trap is to write `power(x, n div 2) * power(x, n div 2)`. That looks the same, but it makes two calls at every level, the tree doubles at every level, and the number of calls comes back to about 2n (31 for n = 10, 255 for n = 100, 1,023 for n = 500).

> [!worked] 3 to the power 13
> The exponents the calls visit are 13, 6, 3, 1 and 0: **5 calls**. The base case gives 1. n = 1 is odd: 3 × 1 × 1 = 3. n = 3 is odd: 3 × 3 × 3 = 27. n = 6 is even: 27 × 27 = 729. n = 13 is odd: 3 × 729 × 729 = **1,594,323**.

**With a modulus.** For a huge n the power itself cannot be held: 2 to the power 10¹⁸ has about 3 × 10¹⁷ digits. The problems ask for the answer modulo d, and the rule `(a × b) mod d = ((a mod d) × (b mod d)) mod d` lets every product be reduced at once, so no number is ever larger than d²:

```pseudo
function power_mod(x, n, d)
    if n is 0 then return 1 mod d             // not 1: with d = 1 every answer is 0
    half = power_mod(x, n div 2, d)
    result = (half * half) mod d
    if n is odd then result = (result * x) mod d
    return result
```

> [!worked] 2 to the power 10, modulo 1,000
> The exponents are 10, 5, 2, 1, 0. The base case gives 1. n = 1: 1 × 1 = 1, then × 2 = 2. n = 2: 2 × 2 = 4. n = 5: 4 × 4 = 16, then × 2 = 32. n = 10: 32 × 32 = 1,024, and 1,024 mod 1,000 = **24**. Check: 2¹⁰ = 1,024.

## The kth symbol: read a row from its parent

Row 1 is `0`. In each next row every `0` becomes `01` and every `1` becomes `10`:

| Row | Symbols |
|---|---|
| 1 | 0 |
| 2 | 01 |
| 3 | 0110 |
| 4 | 01101001 |

Row n has 2ⁿ⁻¹ symbols, so row 30 has 536,870,912. What is the symbol at place k of row n? The symbol at place p of a row has its two children at places 2p − 1 and 2p of the next row. Turned around, **place k came from place (k + 1) div 2 of the row above**: an odd place is the first child and has the parent's symbol, and an even place is the second child and has the other one.

```mermaid
flowchart TD
  R1["row 1|0"]:::blue --> A["row 2, place 1|0"]:::orange
  R1 --> B["row 2, place 2|1"]:::orange
  A --> C["row 3, place 1|0"]:::green
  A --> D["row 3, place 2|1"]:::green
  B --> E["row 3, place 3|1"]:::green
  B --> F["row 3, place 4|0"]:::green
```
Figure: Every symbol has two children. Place 4 of row 3 is the second child of a 1, so it is 0.

```pseudo
function kth(n, k)
    if n is 1 then return 0                   // row 1 is just 0
    parent = kth(n - 1, (k + 1) div 2)
    if k is odd then return parent            // first child: the same symbol
    return 1 - parent                         // second child: the other symbol
```

The recursion goes up one row at a time, so it makes n calls and builds no row. Row 30, place 1,000,000 takes 30 calls.

> [!worked] Row 4, place 6
> The calls ask place 6 of row 4, then place 3 of row 3, then place 2 of row 2, then place 1 of row 1, which answers 0. Back down: place 2 is even, so flip: 1. Place 3 is odd, so keep: 1. Place 6 is even, so flip: **0**. Row 4 is `01101001`, and its 6th symbol is 0.

**A shortcut.** Going to the parent drops the last bit of k − 1, and the symbol flips when that bit is 1. So the symbol is the parity of the number of 1 bits of k − 1: for place 6, k − 1 = 5 = 101 has two ones, which is even, so 0.

## A chain that ends: the magic number

Add the digits of a number, then the digits of the result, until one digit is left. The number is **magic** if that digit is 1.

```pseudo
function is_magic(n)
    if n < 10 then return n is 1              // base case: one digit
    return is_magic(digit_sum(n))             // a call on a new value, not on n - 1
```

> [!worked] 83,557
> 8 + 3 + 5 + 5 + 7 = 28, then 2 + 8 = 10, then 1 + 0 = 1: three steps, and the result is 1, so it is **magic**. For 99 the chain is 18, then 9: not magic.

The chain is short because a digit sum is tiny next to the number: 999,999,999,999,999 reaches one digit in 2 steps. A number and its digit sum leave the same remainder when divided by 9, so a number n > 0 is magic exactly when **n mod 9 is 1** (the digital root is 1 + ((n − 1) mod 9)). The recursion is the answer to give first, and the formula the one to follow with its reason.

## Building a list on the way back: the Gray code

A **Gray code** of n bits lists all 2ⁿ numbers of n bits so that each differs from the one before in exactly one bit. Build it by reflection:

```pseudo
function gray(n)
    if n is 0 then return the list [0]
    smaller = gray(n - 1)
    top = 2 to the power (n - 1)
    reflected = each number of smaller in reverse order, with top added
    return smaller followed by reflected
```

The code for n bits is the code for n − 1 bits, then the same list backwards with the new top bit set.

> [!worked] Three bits
> 1 bit: 0, 1. 2 bits: 0, 1, then 1, 0 backwards with 2 added: 3, 2, giving 0, 1, 3, 2. 3 bits: 0, 1, 3, 2, then 2, 3, 1, 0 backwards with 4 added: 6, 7, 5, 4. The code is **0, 1, 3, 2, 6, 7, 5, 4**, or in binary 000, 001, 011, 010, 110, 111, 101, 100: one bit changes at every step.

Why it works: inside the first half the neighbours differ by one bit because they do in the smaller code; inside the second half they are the same pairs with the same top bit; at the seam the last number of the first half, x, meets x with the top bit set, a difference of that one bit. A plain copy instead of a reflection would jump from the last entry to the first, which can differ in many bits. The number at place i is also `i xor (i shifted right by one)`: for i = 5, 101 xor 010 = 111 = 7, the sixth entry above.

## Counting the cost of a recursion

The **time** of a recursion is the number of calls times the work in each call, and its **memory** is the depth plus what the frames hold. Draw the tree of calls: the boxes are the calls, the height is the depth, and the work is written in the boxes. Six shapes, measured by counting at n = 16:

| Shape | What a call does | Count at n = 16 | Grows as |
|---|---|---|---|
| peel | one call on n − 1 | 17 calls | n |
| halve | one call on n / 2 | 6 calls | log n |
| two halves | two calls on n / 2 | 31 calls | n |
| two peels | two calls on n − 1 | 131,071 calls | 2ⁿ |
| slices | one call on n − 1, copying the rest | 120 items copied | n² |
| merge shape | two calls on n / 2 and n items touched to join | 64 items touched | n log n |

Three habits: **count the boxes**, not the lines of code; **multiply by the work in a box** (a copy of the rest makes "slices" cost n² where "peel" costs n); and keep **time and depth apart**: "two peels" makes 131,071 calls but never more than 17 wait at once, so it is slow without being deep. The rules behind the table are the recurrence relations of the next lecture.

```mermaid
flowchart TD
  P["A recursion on a list,|a text or a number"]:::blue --> H{"How does the|input shrink?"}
  H -->|"by one"| N["n calls, n deep|fine for short inputs"]:::orange
  H -->|"by half, one call"| L["log n calls|log n deep"]:::green
  H -->|"by half, two calls"| T["n calls|log n deep"]:::green
  H -->|"by one, two calls"| E["2 to the n calls|check for repeats"]:::pink
```
Figure: The way the input shrinks, and the number of calls, tell you which row of the table the recursion is in.

## A recipe, extended

1. Say in one sentence what the function takes and returns.
2. Write the base case first, for the smallest input.
3. Choose **how the input shrinks** (by one, by half, by a digit, to a parent) and write it next to the base case.
4. Write the recursive case on trust, and check every call moves toward the base case.
5. Pass positions, not copies, and keep a half in a variable if you use it twice.
6. Count the calls, the depth and the work in a call before you trust it on a large input.

> [!model] A game of twenty questions. "Is it more than 500,000?" throws half of the numbers away, and the same question about what is left throws half again: 20 questions are enough for a million numbers, because 2²⁰ is more than a million. Every halving recursion is this game: the range becomes half of itself until one item is left.

> [!say] "I can shrink a list by one item or by half. By one item it is n calls n deep; by half it is about log n deep. I pass positions so I never copy, and when I halve an exponent I work the half out once. To judge a recursion I count its calls and multiply by the work in each, and I look at its depth separately."

## Key terms

- **Peeling:** shrinking by one item at each call; n + 1 calls for n items, n + 1 deep.
- **Halving:** shrinking by cutting in half; about log₂ n levels.
- **Depth:** the calls waiting at once at the deepest point; the memory of the call stack.
- **Tree of calls:** the calls drawn with each joined to the calls it made; its boxes are the time, its height the depth.
- **Binary exponentiation:** xⁿ by squaring xⁿᐟ², with one more x for an odd n; about log₂ n steps.
- **Modular exponentiation:** xⁿ mod d, reducing after every multiplication so no number passes d².
- **Parent (grammar):** the symbol the one at place k was made from, at place (k + 1) div 2 of the row above.
- **Digital root:** the one digit left after adding digits again and again; 1 + ((n − 1) mod 9) for n > 0.
- **Gray code:** the numbers of n bits in an order where neighbours differ in one bit; built by reflection.
- **Recurrence relation:** the cost of a recursion in terms of its cost for smaller inputs, such as T(n) = T(n / 2) + 1.

## Interview questions

### How would you compute xⁿ efficiently? {basic}

Halve the exponent: for even n, xⁿ is the square of xⁿᐟ²; for odd n it is x times the square of x⁽ⁿ⁻¹⁾ᐟ². The half is worked out once, so there is one call on half the size and about log₂ n calls, against n for multiplying one factor at a time. For a huge exponent the question asks for the answer modulo d, and every product is reduced with mod d. The trap is calling the function twice for the half, which brings the cost back to about n.

### Why is recursion on slices slow, and what do you do? {basic}

Each slice copies the rest, so slicing at every call copies n − 1, then n − 2, and so on: n(n − 1) / 2 items, O(n²) for a job that is O(n). Pass the positions lo and hi, or one index, down the calls and leave the list where it is.

### What are the time and space of a recursive function? {tricky}

The time is the number of calls times the work in each call. The number of calls comes from the tree: one call on n − 1 is n, one on n / 2 is log n, two on n / 2 is n, two on n − 1 is 2ⁿ. The space is the depth, since only the calls on one path wait at once, plus what each frame holds. They can differ a lot: two calls on n − 1 take 2ⁿ time and only O(n) space.

### Find the kth symbol in row n of the grammar 0 → 01, 1 → 10, starting with row 1 = 0. {tricky}

Do not build the row, which has 2ⁿ⁻¹ symbols. Place k came from place (k + 1) div 2 of the row above, and it is the same symbol if k is odd and the other one if k is even. So the function is 0 for n = 1, and otherwise asks about the parent and flips the answer for an even k: n calls and O(n) stack. A shortcut is the parity of the number of 1 bits in k − 1.

### Generate the n-bit Gray code. {tricky}

The code for 0 bits is the list [0]. The code for n bits is the code for n − 1 bits followed by the same list in reverse with 2ⁿ⁻¹ added to each number. The reflection makes the seam differ in just the new top bit. It has 2ⁿ numbers. Without recursion, the number at place i is i xor (i shifted right by one).

### Your power function is correct but takes forever for n = 10⁹. Why? {scenario}

It probably halves the exponent but calls itself twice for the half, so each level makes two calls and the tree has about n leaves again: about 2 × 10⁹ calls. I would store the half in a variable and call once, which takes about 30 calls. For a modulus I would also reduce after each multiplication, and in Python the built-in pow(x, n, d) does all of it.

### A recursion over a list of 100,000 items crashes in Python. What do you do? {scenario}

Peeling one item at a time needs a frame for every item, and the default limit is about 1,000. I would not just raise the limit. For a sum or a count, a loop is the better program. If the job is naturally a recursion, I would cut the range in half, which is about 18 calls deep for 100,000 items, and pass positions so nothing is copied.

> [!cheat]
> - Two ways to shrink a list: peel one (n + 1 calls, n + 1 deep) or cut in half (2n − 1 calls, about log₂ n + 1 deep).
> - Pass positions; a slice at every call copies n(n − 1) / 2 items in all.
> - A text is built on the way back: the piece added after the call comes out in order, before the call reversed.
> - xⁿ: halve the exponent, work the half out ONCE: about log₂ n calls; asking twice brings back about 2n. Modular: reduce after every multiplication, and the base case is 1 mod d.
> - kth symbol: place k came from place (k + 1) div 2; odd keeps the symbol, even flips it; n calls; or parity of the 1 bits of k − 1.
> - Magic number: recurse on the digit sum; magic exactly when n mod 9 is 1 (n > 0).
> - Gray code: the code for n − 1 bits, then reversed with 2ⁿ⁻¹ added; or i xor (i shifted right by one).
> - Cost = calls × work per call; memory = depth. At n = 16: peel 17, halve 6, two halves 31, two peels 131,071, slices 120 copied, merge shape 64 touched.

**Further reading:** Wikipedia, "Exponentiation by squaring", "Thue–Morse sequence", "Digital root", "Gray code" and "Master theorem (analysis of algorithms)" · Python documentation, built-in `pow`
