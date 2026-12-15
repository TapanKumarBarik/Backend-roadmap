# Recursion 1

<!-- hero: recursion -->
**Track 04: Advanced DSA 1 · Lecture 40 of 182 · Day 41** · Prerequisites: [Recursion 1](../../03-problem-solving-foundations-2/06-recursion-1/README.md) (lecture 22): the base case, the recursive case and the call stack; [Recursion 2](../../03-problem-solving-foundations-2/07-recursion-2/README.md) (lecture 23): halving the exponent and chains that end; [Maths: Modular Arithmetic](../04-maths-modular-arithmetic/README.md) (lecture 34): remainders, and why 10 leaves the remainder 1 when divided by 9; [Bit Manipulation 2](../09-bit-manipulation-2/README.md) (lecture 39): going over bits from the top

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/04-advanced-dsa-1/10-recursion-1.pdf) (8 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **A recursion is a rule plus a base case, and its cost is the number of calls.** Write the rule as it stands, count the calls, and then ask which calls are wasted.
> 2. **Halve the exponent:** `x^n` is the square of `x^(n // 2)`, times one more `x` when n is odd; the base case `n = 0` gives `1 % d`. For n = 10¹⁸ that is 61 calls, where multiplying n times would take about 30 years.
> 3. **Digits:** `digit_sum(n) = n % 10 + digit_sum(n // 10)`, with `digit_sum(0) = 0`: 20 calls for 10¹⁸. And because 10 leaves the remainder 1 mod 9, every sum of digits keeps the number's remainder: a number is magic exactly when `n % 9 == 1`.
> 4. **A rule that calls itself three times costs 1.84ⁿ calls** (2,700,421 for n = 25). A table of answers brings it to about 3n calls, and three variables that slide along bring it to n steps with no stack.
> 5. **Fibonacci for n up to 10¹⁸:** let the recursion return the pair `(F(n), F(n + 1))`. A pair for n comes from the pair for n − 1 with one addition (n calls), or from the pair for `n // 2` with `F(2k) = a * (2b - a)` and `F(2k + 1) = a² + b²` (61 calls for 10¹⁸).
> 6. **Where the work goes decides the order:** a print after the recursive call prints in reverse, a print before it prints in order.

## Roadmap

Lectures 22, 23 and 24 taught recursion: the base case, the call stack, halving, and recurrences. The problems of this day are the ones you met there, and one more, and this lecture builds each of them a different way: **a ladder**. Each starts from the rule as it stands, counts what it costs, and removes the waste one step at a time. Two of them go further than before. Is magic ends in a **closed form** with no chain at all, and Fibonacci reaches an n of 10¹⁸ by **doubling**, the idea left as a challenge in lecture 23.

Each problem is taught the same way as in the last lectures, so that you can find the next one yourself: **by hand** on a tiny input, then **the slow way** with its cost counted, then **one change at a time**, each step checked against the one before, with the **finished version last**.

The day has seven problems in the problem map. Six are on the site already: [Implement Power Function](/practice/code/implement-power-function/), [Sum of Digits!](/practice/code/sum-of-digits/), [Is magic?](/practice/code/is-magic/), [Another sequence problem](/practice/code/another-sequence-problem/), [Find Factorial!](/practice/code/find-factorial/) and [Print reverse string](/practice/code/print-reverse-string/). One is new: Find Fibonacci - II. The map gives a one-line description of each problem and not its statement, so the statements on the site are our own: for Find Fibonacci - II, n goes up to 10¹⁸ and the answer is taken modulo 10⁹ + 7.

After this lecture you will be able to:

- write the power function with a recursion that halves the exponent, and count its calls
- write the digit sum as a recursion, and say what each call waits for
- turn the chain of Is magic into a test on `n % 9`, and say why it works
- write a rule with several calls, count the calls it makes, and remove the repeats with a table or with a loop
- find a Fibonacci number for n up to 10¹⁸ by halving n
- say where a print belongs in a recursion to print in order or in reverse

> [!key] A recursion needs a base case and a call on something smaller; its cost is the number of calls, and the waste is calls that ask the same thing again. `x^n` halves the exponent in about log2 n calls. The sum of the digits is `n % 10 + digit_sum(n // 10)`, and a digit sum keeps the remainder mod 9, so Is magic is `n % 9 == 1`. A rule with three calls costs 1.84ⁿ unless the answers are kept or walked up from the start. Fibonacci can return a pair and halve n with `F(2k) = a(2b − a)` and `F(2k + 1) = a² + b²`. A print after the call prints backwards.

## A puzzle: the stairs

A staircase has 5 steps. You may climb 1 or 2 steps at a time. In how many different ways can you reach the top?

Think about the **last move**. Either it was a single step, coming from step 4, or a double step, coming from step 3. So the number of ways to reach step 5 is the number of ways to reach step 4 plus the number of ways to reach step 3. With 1 way to reach step 1 and 2 ways to reach step 2 (1 + 1, or 2), the counts go 1, 2, 3, 5, **8**. The answer is **8**. It is a rule that is written in terms of itself, `ways(n) = ways(n - 1) + ways(n - 2)`, with two small cases to stop it: a recursion. These are the **Fibonacci numbers**, and counting what this rule costs is the lesson of the last third of this lecture.

## Implement Power Function: halving the exponent

[Implement Power Function](/practice/code/implement-power-function/) asks for `(x ** n) % d`, with n up to 10¹⁸, using a recursion that halves the exponent.

### By hand

What is 2¹⁰ mod 1000?

<details>
<summary>Answer</summary>

2¹⁰ = 1024, and 1024 mod 1000 = **24**.

</details>

### Step 1: multiply n times

Multiply by x, n times, taking the remainder after every multiplication so that the numbers stay small.

````carousel

```python
# Step 1, the slow way: (x ** n) % d. Multiply by x, n times, taking the
# remainder after every multiplication so that the numbers stay small.
# We count the multiplications.
def power_loop(x, n, d):
    result = 1 % d
    for _ in range(n):
        result = result * x % d
    return result, n


for x, n, d in [(2, 10, 1000), (3, 13, 10**9 + 7), (-2, 3, 5), (7, 0, 1),
                (5, 117, 19)]:
    print(f"power({x}, {n}, {d}) = {power_loop(x, n, d)}")
print("n = 10^18: 10^18 multiplications, about 30 years at 10^9 a second")
```

```text
power(2, 10, 1000) = (24, 10)
power(3, 13, 1000000007) = (1594323, 13)
power(-2, 3, 5) = (2, 3)
power(7, 0, 1) = (0, 0)
power(5, 117, 19) = (1, 117)
n = 10^18: 10^18 multiplications, about 30 years at 10^9 a second
```

<!-- slide -->

```javascript
// Step 1, the slow way: (x ** n) % d. Multiply by x, n times, taking the
// remainder after every multiplication so that the numbers stay small.
// We count the multiplications. (BigInt: the products reach 10^18.)
function powerLoop(x, n, d) {
  let result = 1n % d;
  for (let i = 0; i < n; i++) result = (((result * x) % d) + d) % d;
  return `(${result}, ${n})`;
}

const cases = [[2, 10, 1000], [3, 13, 1000000007], [-2, 3, 5], [7, 0, 1],
  [5, 117, 19]];
for (const [x, n, d] of cases) {
  const answer = powerLoop(BigInt(x), n, BigInt(d));
  console.log(`power(${x}, ${n}, ${d}) = ${answer}`);
}
console.log("n = 10^18: 10^18 multiplications, about 30 years at",
  "10^9 a second");
```

```text
power(2, 10, 1000) = (24, 10)
power(3, 13, 1000000007) = (1594323, 13)
power(-2, 3, 5) = (2, 3)
power(7, 0, 1) = (0, 0)
power(5, 117, 19) = (1, 117)
n = 10^18: 10^18 multiplications, about 30 years at 10^9 a second
```

````

It is right, and its cost is n multiplications: 117 for the last example, and for n = 10¹⁸ it is 10¹⁸, about 30 years at a billion a second.

### Step 2: halve the exponent

`x^n` is the square of `x^(n // 2)`, with one more x when n is odd (Wikipedia gives this as exponentiation by squaring: the base is squared and the exponent halved, and an odd exponent peels off one factor). So the recursion asks for the **half**, squares it, takes the remainder, and multiplies by x if n is odd. The **base case** is n = 0: the answer is `1 % d`, which is 0 when d is 1. A negative x needs no special care in Python, since `%` always gives a result from 0 to d − 1; in JavaScript the result is moved up from a negative remainder.

<!-- play: power-steps -->
````carousel

```python
# Step 2, the finished version: halve the exponent. x ** n is the square
# of x ** (n // 2), times one more x when n is odd. So the recursion asks
# for the half, squares it (taking the remainder), and multiplies by x if
# n is odd. The base case is n = 0, where the answer is 1 % d. A negative
# x is fine: Python's % always gives a result from 0 to d - 1. We count the
# calls. Step 1 is the check.
calls = 0


def power(x, n, d, show=False, depth=0):
    global calls
    calls += 1
    if n == 0:
        result = 1 % d
    else:
        half = power(x, n // 2, d, show, depth + 1)
        result = half * half % d
        if n % 2 == 1:
            result = result * x % d
    if show:
        print("  " * depth + f"power({x}, {n}) = {result}")
    return result


def power_loop(x, n, d):
    result = 1 % d
    for _ in range(n):
        result = result * x % d
    return result


print("3 ^ 13:")
print("  =", power(3, 13, 10**9 + 7, show=True))
for x, n, d in [(2, 10, 1000), (-2, 3, 5), (7, 0, 1)]:
    print(f"power({x}, {n}, {d}) = {power(x, n, d)}")
calls = 0
print("power(2, 10^18, 10^9 + 7) =", power(2, 10**18, 10**9 + 7))
print("calls for n = 10^18:", calls)
wrong = 0
for x in range(-5, 6):
    for n in range(0, 121):
        for d in (1, 2, 7, 10, 1000, 10**9 + 7):
            wrong += power(x, n, d) != power_loop(x, n, d)
print("x in -5..5, n up to 120, six moduli against step 1:", wrong, "wrong")
```

```text
3 ^ 13:
        power(3, 0) = 1
      power(3, 1) = 3
    power(3, 3) = 27
  power(3, 6) = 729
power(3, 13) = 1594323
  = 1594323
power(2, 10, 1000) = 24
power(-2, 3, 5) = 2
power(7, 0, 1) = 0
power(2, 10^18, 10^9 + 7) = 719476260
calls for n = 10^18: 61
x in -5..5, n up to 120, six moduli against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: halve the exponent. x ** n is the square
// of x ** (n // 2), times one more x when n is odd. So the recursion asks
// for the half, squares it (taking the remainder), and multiplies by x if
// n is odd. The base case is n = 0, where the answer is 1 % d. A negative
// x needs one fix in JavaScript: its % can be negative, so it is moved up
// to 0 .. d - 1. We count the calls. Step 1 is the check. (BigInt: the
// products reach 10^18.)
let calls = 0;
const fix = (value, d) => ((value % d) + d) % d;

function power(x, n, d, trace = false, depth = 0) {
  calls += 1;
  let result;
  if (n === 0n) {
    result = 1n % d;
  } else {
    const half = power(x, n / 2n, d, trace, depth + 1);
    result = fix(half * half, d);
    if (n % 2n === 1n) result = fix(result * x, d);
  }
  if (trace) {
    console.log("  ".repeat(depth) + `power(${x}, ${n}) = ${result}`);
  }
  return result;
}

function powerLoop(x, n, d) {
  let result = 1n % d;
  for (let i = 0n; i < n; i++) result = fix(result * x, d);
  return result;
}

const P = 1000000007n;
console.log("3 ^ 13:");
console.log("  =", String(power(3n, 13n, P, true)));
for (const [x, n, d] of [[2n, 10n, 1000n], [-2n, 3n, 5n], [7n, 0n, 1n]]) {
  console.log(`power(${x}, ${n}, ${d}) = ${power(x, n, d)}`);
}
calls = 0;
const big = power(2n, 10n ** 18n, P);
console.log("power(2, 10^18, 10^9 + 7) =", String(big));
console.log("calls for n = 10^18:", calls);
let wrong = 0;
for (let x = -5n; x <= 5n; x++) {
  for (let n = 0n; n <= 120n; n++) {
    for (const d of [1n, 2n, 7n, 10n, 1000n, P]) {
      if (power(x, n, d) !== powerLoop(x, n, d)) wrong++;
    }
  }
}
console.log("x in -5..5, n up to 120, six moduli against step 1:", wrong,
  "wrong");
```

```text
3 ^ 13:
        power(3, 0) = 1
      power(3, 1) = 3
    power(3, 3) = 27
  power(3, 6) = 729
power(3, 13) = 1594323
  = 1594323
power(2, 10, 1000) = 24
power(-2, 3, 5) = 2
power(7, 0, 1) = 0
power(2, 10^18, 10^9 + 7) = 719476260
calls for n = 10^18: 61
x in -5..5, n up to 120, six moduli against step 1: 0 wrong
```

````

The trace for 3¹³ shows the calls going down, 13, 6, 3, 1, 0, and the answers coming back: 1, 3, 27, 729, 1,594,323. For n = 10¹⁸ the recursion makes **61 calls**, one for each bit of n and the base case; Wikipedia says the method needs at most the logarithm of n multiplications, against n − 1 for the trivial one. The check is step 1 for x from −5 to 5, n up to 120 and six moduli.

## Sum of Digits: a number that shrinks

[Sum of Digits!](/practice/code/sum-of-digits/) asks for the sum of the decimal digits of n, written as a recursion.

### By hand

What is the sum of the digits of 1729?

<details>
<summary>Answer</summary>

1 + 7 + 2 + 9 = **19**.

</details>

### Step 1: a loop

Take the last digit, `n % 10`, add it, and cut it off, `n // 10`, until nothing is left.

````carousel

```python
# Step 1, the slow way: the sum of the digits of n. A loop that takes the
# last digit (n % 10), adds it, and cuts it off (n // 10), until nothing
# is left. We count the digits taken.
def digit_sum_loop(n):
    total = 0
    steps = 0
    while n:
        total += n % 10
        n //= 10
        steps += 1
    return total, steps


for n in (1729, 0, 99, 987654321, 10**18):
    print(f"{n:>19} -> {digit_sum_loop(n)}")
```

```text
               1729 -> (19, 4)
                  0 -> (0, 0)
                 99 -> (18, 2)
          987654321 -> (45, 9)
1000000000000000000 -> (1, 19)
```

<!-- slide -->

```javascript
// Step 1, the slow way: the sum of the digits of n. A loop that takes the
// last digit (n % 10), adds it, and cuts it off (n // 10), until nothing
// is left. We count the digits taken. (BigInt: n reaches 10^18.)
function digitSumLoop(n) {
  let total = 0n;
  let steps = 0;
  while (n) {
    total += n % 10n;
    n /= 10n;
    steps += 1;
  }
  return `(${total}, ${steps})`;
}

for (const n of [1729n, 0n, 99n, 987654321n, 10n ** 18n]) {
  console.log(`${String(n).padStart(19)} -> ${digitSumLoop(n)}`);
}
```

```text
               1729 -> (19, 4)
                  0 -> (0, 0)
                 99 -> (18, 2)
          987654321 -> (45, 9)
1000000000000000000 -> (1, 19)
```

````

It is right, and the steps are the digits: 19 for 10¹⁸.

### Step 2: the same rule as a recursion

The loop says the same thing as a rule: the sum of the digits of n is its last digit plus the sum of the digits of what is left, `n % 10 + digit_sum(n // 10)`. That is a recursion if it has a **base case**: n = 0 has no digits, and the sum 0. Each call waits for the next one to answer, and the answers come back up.

<!-- play: call-trace -->
````carousel

```python
# Step 2, the finished version: the same rule written as a recursion. The
# sum of the digits of n is its last digit plus the sum of the digits of
# what is left when the last digit is cut off: n % 10 + digit_sum(n // 10).
# The base case is n = 0, which has no digits and the sum 0. The trace shows
# the calls going down, each waiting for the next, and the answers coming
# back up. Step 1 is the check.
calls = 0


def digit_sum(n, show=False, depth=0):
    global calls
    calls += 1
    if show:
        print("  " * depth + f"digit_sum({n})")
    if n == 0:
        result = 0
    else:
        result = n % 10 + digit_sum(n // 10, show, depth + 1)
    if show:
        print("  " * depth + f"= {result}")
    return result


def digit_sum_loop(n):
    total = 0
    while n:
        total += n % 10
        n //= 10
    return total


print("digit_sum(1729) =", digit_sum(1729, show=True))
for n in (0, 99, 10**18):
    calls = 0
    print(f"digit_sum({n}) = {digit_sum(n)}, {calls} calls")
wrong = sum(digit_sum(n) != digit_sum_loop(n) for n in range(3000))
wrong += sum(digit_sum(n) != digit_sum_loop(n)
             for n in (10**18 - 1, 123456789123456789, 10**17 + 5))
print("n below 3000 and three big ones against step 1:", wrong, "wrong")
```

```text
digit_sum(1729)
  digit_sum(172)
    digit_sum(17)
      digit_sum(1)
        digit_sum(0)
        = 0
      = 1
    = 8
  = 10
= 19
digit_sum(1729) = 19
digit_sum(0) = 0, 1 calls
digit_sum(99) = 18, 3 calls
digit_sum(1000000000000000000) = 1, 20 calls
n below 3000 and three big ones against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: the same rule written as a recursion. The
// sum of the digits of n is its last digit plus the sum of the digits of
// what is left when the last digit is cut off: n % 10 + digit_sum(n // 10).
// The base case is n = 0, which has no digits and the sum 0. The trace
// shows the calls going down, each waiting for the next, and the answers
// coming back up. Step 1 is the check. (BigInt: n reaches 10^18.)
let calls = 0;

function digitSum(n, trace = false, depth = 0) {
  calls += 1;
  if (trace) console.log("  ".repeat(depth) + `digit_sum(${n})`);
  let result = 0n;
  if (n !== 0n) result = (n % 10n) + digitSum(n / 10n, trace, depth + 1);
  if (trace) console.log("  ".repeat(depth) + `= ${result}`);
  return result;
}

function digitSumLoop(n) {
  let total = 0n;
  while (n) {
    total += n % 10n;
    n /= 10n;
  }
  return total;
}

console.log("digit_sum(1729) =", String(digitSum(1729n, true)));
for (const n of [0n, 99n, 10n ** 18n]) {
  calls = 0;
  console.log(`digit_sum(${n}) = ${digitSum(n)}, ${calls} calls`);
}
let wrong = 0;
for (let n = 0n; n < 3000n; n++) {
  if (digitSum(n) !== digitSumLoop(n)) wrong++;
}
for (const n of [10n ** 18n - 1n, 123456789123456789n, 10n ** 17n + 5n]) {
  if (digitSum(n) !== digitSumLoop(n)) wrong++;
}
console.log("n below 3000 and three big ones against step 1:", wrong,
  "wrong");
```

```text
digit_sum(1729)
  digit_sum(172)
    digit_sum(17)
      digit_sum(1)
        digit_sum(0)
        = 0
      = 1
    = 8
  = 10
= 19
digit_sum(1729) = 19
digit_sum(0) = 0, 1 calls
digit_sum(99) = 18, 3 calls
digit_sum(1000000000000000000) = 1, 20 calls
n below 3000 and three big ones against step 1: 0 wrong
```

````

The trace for 1729 shows the calls 1729, 172, 17, 1, 0 going down, each indented under the one that is waiting for it, and the answers 0, 1, 8, 10, 19 coming back. The calls are the digits plus the base case: 20 for 10¹⁸, a stack 20 deep. The check is step 1 for every n below 3,000 and three numbers near 10¹⁸.

## Is magic?: a chain that ends

[Is magic?](/practice/code/is-magic/) asks whether adding the digits of n, then the digits of the result, and so on until one digit is left, ends in 1.

### By hand

Is 83557 magic? And 99?

<details>
<summary>Answer</summary>

83557: 8 + 3 + 5 + 5 + 7 = 28, then 2 + 8 = 10, then 1 + 0 = **1**: magic. 99: 9 + 9 = 18, then 1 + 8 = 9: **not** magic.

</details>

### Step 1: the chain as a recursion

A number of one digit is magic exactly when it is 1; any other number is magic when the sum of its digits is. We count the rounds of adding.

````carousel

```python
# Step 1, the slow way: Is magic? A number is magic if adding its digits,
# then the digits of the result, and so on until one digit is left, ends
# in 1. Write it as the problem says, a recursion: a number of one digit
# is magic exactly when it is 1, and any other number is magic when the
# sum of its digits is. We count the rounds of adding.
def digit_sum(n):
    return 0 if n == 0 else n % 10 + digit_sum(n // 10)


def is_magic(n, rounds=0, chain=None):
    if chain is not None:
        chain.append(n)
    if n < 10:
        return n == 1, rounds
    return is_magic(digit_sum(n), rounds + 1, chain)


chain = []
print("83557:", is_magic(83557, chain=chain), "chain", chain)
for n in (99, 10, 1, 9, 10**18, 999999999999999999):
    print(f"{n:>19} -> {is_magic(n)}")
most = max(range(1, 20000), key=lambda n: is_magic(n)[1])
print("most rounds below 20000:", is_magic(most)[1], "for", most)
```

```text
83557: (True, 3) chain [83557, 28, 10, 1]
                 99 -> (False, 2)
                 10 -> (True, 1)
                  1 -> (True, 0)
                  9 -> (False, 0)
1000000000000000000 -> (True, 1)
 999999999999999999 -> (False, 2)
most rounds below 20000: 3 for 199
```

<!-- slide -->

```javascript
// Step 1, the slow way: Is magic? A number is magic if adding its digits,
// then the digits of the result, and so on until one digit is left, ends
// in 1. Write it as the problem says, a recursion: a number of one digit
// is magic exactly when it is 1, and any other number is magic when the
// sum of its digits is. We count the rounds of adding.
// (BigInt: n reaches 10^18.)
const digitSum = (n) => (n === 0n ? 0n : (n % 10n) + digitSum(n / 10n));

function isMagic(n, rounds = 0, chain = null) {
  if (chain) chain.push(n);
  if (n < 10n) return [n === 1n, rounds];
  return isMagic(digitSum(n), rounds + 1, chain);
}

const text = ([ok, rounds]) => `(${ok ? "True" : "False"}, ${rounds})`;
const chain = [];
const first = text(isMagic(83557n, 0, chain));
console.log("83557:", first, "chain", "[" + chain.join(", ") + "]");
for (const n of [99n, 10n, 1n, 9n, 10n ** 18n, 999999999999999999n]) {
  console.log(`${String(n).padStart(19)} -> ${text(isMagic(n))}`);
}
let most = 1n;
for (let n = 1n; n < 20000n; n++) {
  if (isMagic(n)[1] > isMagic(most)[1]) most = n;
}
console.log("most rounds below 20000:", isMagic(most)[1], "for",
  String(most));
```

```text
83557: (True, 3) chain [83557, 28, 10, 1]
                 99 -> (False, 2)
                 10 -> (True, 1)
                  1 -> (True, 0)
                  9 -> (False, 0)
1000000000000000000 -> (True, 1)
 999999999999999999 -> (False, 2)
most rounds below 20000: 3 for 199
```

````

It is right, and it is short: below 20,000 the longest chain takes 3 rounds, for 199 (199, 19, 10, 1), because the sum of the digits is tiny next to the number.

### Step 2: no chain at all

10 leaves the remainder 1 when divided by 9, and so does every power of 10 (each is a 9, 99, 999, ... plus 1). So a digit d at the place 10ᵏ is d more than a multiple of 9, and a number leaves the **same remainder mod 9 as the sum of its digits**. Every round of adding keeps the remainder, so the single digit the chain ends in has the remainder `n % 9`: it is 1 exactly when `n % 9 == 1`. (Wikipedia calls the single digit the digital root: for n above 0 it is `1 + (n - 1) % 9`, because 10 is 1 mod 9.) So n is magic exactly when `n % 9 == 1`.

````carousel

```python
# Step 2, the finished version: no chain at all. 10 leaves the remainder 1
# when divided by 9, and so does every power of 10, so a number leaves the
# same remainder as the sum of its digits (a digit d at the place 10^k adds
# d * 10^k, which is d more than a multiple of 9). Every round of adding
# keeps the remainder mod 9, so the single digit at the end has the
# remainder n % 9: it is 1 exactly when n % 9 == 1, and 9 when n % 9 == 0.
# So n is magic exactly when n % 9 == 1. Step 1 is the check.
def is_magic_fast(n):
    return n % 9 == 1


def digit_sum(n):
    return 0 if n == 0 else n % 10 + digit_sum(n // 10)


def is_magic(n):
    return n == 1 if n < 10 else is_magic(digit_sum(n))


for n in (83557, 28, 10, 1):
    print(f"{n}: digit sum {digit_sum(n)}, remainders {n % 9} and "
          f"{digit_sum(n) % 9}")
for n in (83557, 99, 10, 1, 9, 10**18, 999999999999999999):
    print(f"{n:>19} -> {is_magic_fast(n)}")
print("the digit the chain ends in is 1 + (n - 1) % 9, for n > 0")
wrong = sum(is_magic_fast(n) != is_magic(n) for n in range(1, 20000))
seed = 3
for _ in range(500):
    seed = (seed * 75 + 74) % 65537
    n = seed * 15213 * 10**9 + seed
    wrong += is_magic_fast(n) != is_magic(n)
print("n up to 20000 and 500 big numbers against step 1:", wrong,
      "wrong")
```

```text
83557: digit sum 28, remainders 1 and 1
28: digit sum 10, remainders 1 and 1
10: digit sum 1, remainders 1 and 1
1: digit sum 1, remainders 1 and 1
              83557 -> True
                 99 -> False
                 10 -> True
                  1 -> True
                  9 -> False
1000000000000000000 -> True
 999999999999999999 -> False
the digit the chain ends in is 1 + (n - 1) % 9, for n > 0
n up to 20000 and 500 big numbers against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: no chain at all. 10 leaves the remainder 1
// when divided by 9, and so does every power of 10, so a number leaves the
// same remainder as the sum of its digits (a digit d at the place 10^k adds
// d * 10^k, which is d more than a multiple of 9). Every round of adding
// keeps the remainder mod 9, so the single digit at the end has the
// remainder n % 9: it is 1 exactly when n % 9 == 1, and 9 when n % 9 == 0.
// So n is magic exactly when n % 9 == 1. Step 1 is the check.
// (BigInt: n reaches 10^18 and more.)
const isMagicFast = (n) => n % 9n === 1n;
const digitSum = (n) => (n === 0n ? 0n : (n % 10n) + digitSum(n / 10n));
const isMagic = (n) => (n < 10n ? n === 1n : isMagic(digitSum(n)));
const yes = (flag) => (flag ? "True" : "False");

for (const n of [83557n, 28n, 10n, 1n]) {
  console.log(`${n}: digit sum ${digitSum(n)}, remainders ${n % 9n} and ` +
    `${digitSum(n) % 9n}`);
}
const samples = [83557n, 99n, 10n, 1n, 9n, 10n ** 18n, 999999999999999999n];
for (const n of samples) {
  console.log(`${String(n).padStart(19)} -> ${yes(isMagicFast(n))}`);
}
console.log("the digit the chain ends in is 1 + (n - 1) % 9, for n > 0");
let wrong = 0;
for (let n = 1n; n < 20000n; n++) {
  if (isMagicFast(n) !== isMagic(n)) wrong++;
}
let seed = 3;
for (let t = 0; t < 500; t++) {
  seed = (seed * 75 + 74) % 65537;
  const n = BigInt(seed) * 15213n * 10n ** 9n + BigInt(seed);
  if (isMagicFast(n) !== isMagic(n)) wrong++;
}
console.log("n up to 20000 and 500 big numbers against step 1:", wrong,
  "wrong");
```

```text
83557: digit sum 28, remainders 1 and 1
28: digit sum 10, remainders 1 and 1
10: digit sum 1, remainders 1 and 1
1: digit sum 1, remainders 1 and 1
              83557 -> True
                 99 -> False
                 10 -> True
                  1 -> True
                  9 -> False
1000000000000000000 -> True
 999999999999999999 -> False
the digit the chain ends in is 1 + (n - 1) % 9, for n > 0
n up to 20000 and 500 big numbers against step 1: 0 wrong
```

````

The first lines show the remainders: 83557, 28, 10 and 1 all leave 1. The check is step 1 for every n below 20,000 and 500 numbers of 20 digits and more.

## Another sequence problem: a rule that calls itself three times

[Another sequence problem](/practice/code/another-sequence-problem/) defines `f(0) = 0`, `f(1) = 1`, `f(2) = 1` and, for n of 3 or more, `f(n) = f(n - 1) + f(n - 2) + f(n - 3) + n`. It asks for `f(n)` modulo 10⁹ + 7, for n up to 10⁶.

### By hand

What are f(3), f(4) and f(5)?

<details>
<summary>Answer</summary>

f(3) = 1 + 1 + 0 + 3 = **5**. f(4) = 5 + 1 + 1 + 4 = **11**. f(5) = 11 + 5 + 1 + 5 = **22**.

</details>

### Step 1: the rule as it stands

````carousel

```python
# Step 1, the slow way: Another sequence problem. f(0) = 0, f(1) = 1,
# f(2) = 1, and f(n) = f(n - 1) + f(n - 2) + f(n - 3) + n for n of 3 or
# more, modulo 1,000,000,007. Write the rule as it stands, a recursion with
# three calls, and count the calls.
MOD = 10**9 + 7
calls = 0


def f(n):
    global calls
    calls += 1
    if n == 0:
        return 0
    if n < 3:
        return 1
    return (f(n - 1) + f(n - 2) + f(n - 3) + n) % MOD


print("f(3), f(4), f(5):", f(3), f(4), f(5))
for n in (10, 15, 20, 25):
    calls = 0
    print(f"f({n}) = {f(n)}, {calls} calls")
print("n = 1000: about 1.84^1000 calls, and a stack 1000 deep")
```

```text
f(3), f(4), f(5): 5 11 22
f(10) = 547, 289 calls
f(15) = 11642, 6094 calls
f(20) = 245239, 128287 calls
f(25) = 5162451, 2700421 calls
n = 1000: about 1.84^1000 calls, and a stack 1000 deep
```

<!-- slide -->

```javascript
// Step 1, the slow way: Another sequence problem. f(0) = 0, f(1) = 1,
// f(2) = 1, and f(n) = f(n - 1) + f(n - 2) + f(n - 3) + n for n of 3 or
// more, modulo 1,000,000,007. Write the rule as it stands, a recursion with
// three calls, and count the calls.
const MOD = 1000000007;
let calls = 0;

function f(n) {
  calls += 1;
  if (n === 0) return 0;
  if (n < 3) return 1;
  return (f(n - 1) + f(n - 2) + f(n - 3) + n) % MOD;
}

console.log("f(3), f(4), f(5):", f(3), f(4), f(5));
for (const n of [10, 15, 20, 25]) {
  calls = 0;
  console.log(`f(${n}) = ${f(n)}, ${calls} calls`);
}
console.log("n = 1000: about 1.84^1000 calls, and a stack 1000 deep");
```

```text
f(3), f(4), f(5): 5 11 22
f(10) = 547, 289 calls
f(15) = 11642, 6094 calls
f(20) = 245239, 128287 calls
f(25) = 5162451, 2700421 calls
n = 1000: about 1.84^1000 calls, and a stack 1000 deep
```

````

It is right and it is a disaster: f(10) makes 289 calls, f(20) makes 128,287 and f(25) makes **2,700,421**. Each call makes three more, and the calls grow by about 1.84 times for each n: for n = 1000 there are more calls than atoms in the universe.

### Step 2: write each answer down

The calls ask for the same terms again and again: f(n) asks for f(n − 2), and so does f(n − 1). Keep a table. Before working a term out, look it up; after, store it. Each term is now worked out once.

````carousel

```python
# Step 2: write each answer down the first time. The recursion asks for the
# same terms again and again (f(n - 2) is asked for by f(n) and by
# f(n - 1)). Keep a table: before working a term out, look it up, and
# after, store it. Each term is now worked out once, so there are about
# n calls that do work, and 3 n calls in all. Step 1 is the check.
MOD = 10**9 + 7
calls = 0


def f(n, memo):
    global calls
    calls += 1
    if n in memo:
        return memo[n]
    if n == 0:
        result = 0
    elif n < 3:
        result = 1
    else:
        before = f(n - 1, memo) + f(n - 2, memo) + f(n - 3, memo)
        result = (before + n) % MOD
    memo[n] = result
    return result


def f_slow(n):
    if n == 0:
        return 0
    if n < 3:
        return 1
    return (f_slow(n - 1) + f_slow(n - 2) + f_slow(n - 3) + n) % MOD


for n in (10, 25, 100, 400):
    calls = 0
    print(f"f({n}) = {f(n, {})}, {calls} calls")
print("a stack 400 deep: the table does not make the stack shorter")
wrong = sum(f(n, {}) != f_slow(n) for n in range(0, 22))
print("n below 22 against step 1:", wrong, "wrong")
```

```text
f(10) = 547, 25 calls
f(25) = 5162451, 70 calls
f(100) = 479304766, 295 calls
f(400) = 784297916, 1195 calls
a stack 400 deep: the table does not make the stack shorter
n below 22 against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: write each answer down the first time. The recursion asks for the
// same terms again and again (f(n - 2) is asked for by f(n) and by
// f(n - 1)). Keep a table: before working a term out, look it up, and
// after, store it. Each term is now worked out once, so there are about
// n calls that do work, and 3 n calls in all. Step 1 is the check.
const MOD = 1000000007;
let calls = 0;

function f(n, memo) {
  calls += 1;
  if (memo.has(n)) return memo.get(n);
  let result;
  if (n === 0) result = 0;
  else if (n < 3) result = 1;
  else {
    const before = f(n - 1, memo) + f(n - 2, memo) + f(n - 3, memo);
    result = (before + n) % MOD;
  }
  memo.set(n, result);
  return result;
}

function fSlow(n) {
  if (n === 0) return 0;
  if (n < 3) return 1;
  return (fSlow(n - 1) + fSlow(n - 2) + fSlow(n - 3) + n) % MOD;
}

for (const n of [10, 25, 100, 400]) {
  calls = 0;
  console.log(`f(${n}) = ${f(n, new Map())}, ${calls} calls`);
}
console.log("a stack 400 deep: the table does not make the stack shorter");
let wrong = 0;
for (let n = 0; n < 22; n++) if (f(n, new Map()) !== fSlow(n)) wrong++;
console.log("n below 22 against step 1:", wrong, "wrong");
```

```text
f(10) = 547, 25 calls
f(25) = 5162451, 70 calls
f(100) = 479304766, 295 calls
f(400) = 784297916, 1195 calls
a stack 400 deep: the table does not make the stack shorter
n below 22 against step 1: 0 wrong
```

````

f(25) now takes **70 calls** instead of 2,700,421, and f(400) takes 1,195, about three calls for each n. But the stack is still as deep as n: 400 levels here, and every language has a limit on that (about 1,000 in Python, fewer in the engine behind the Run button), so for n = 10⁶ it would overflow. The check is step 1 for n below 22.

### Step 3: walk up from the start

A term needs only the three before it. Keep three numbers, `a = f(k - 3)`, `b = f(k - 2)` and `c = f(k - 1)`, and slide them along: the new term is `a + b + c + k`, and the three become `b`, `c` and the new term. n steps, no table, no stack.

````carousel

```python
# Step 3, the finished version: walk up from the start. A term needs only
# the three before it, so keep three numbers, a = f(k - 3), b = f(k - 2)
# and c = f(k - 1), and slide them along: n steps, no stack, no table.
# Step 2 is kept as the check, for n up to 800.
MOD = 10**9 + 7


def nth_term(n, show=False):
    if n < 3:
        return [0, 1, 1][n]
    a, b, c = 0, 1, 1
    for k in range(3, n + 1):
        a, b, c = b, c, (a + b + c + k) % MOD
        if show and k < 7:
            print(f"  k = {k}: f({k}) = {c}")
    return c


def f(n, memo):
    if n in memo:
        return memo[n]
    if n == 0:
        result = 0
    elif n < 3:
        result = 1
    else:
        before = f(n - 1, memo) + f(n - 2, memo) + f(n - 3, memo)
        result = (before + n) % MOD
    memo[n] = result
    return result


print("the first terms:")
print("  f(10) =", nth_term(10, show=True))
for n in (0, 1, 2, 25, 10**5, 10**6):
    print(f"f({n}) = {nth_term(n)}")
memo = {}
wrong = sum(nth_term(n) != f(n, memo) for n in range(0, 800))
print("n below 800 against step 2:", wrong, "wrong")
```

```text
the first terms:
  k = 3: f(3) = 5
  k = 4: f(4) = 11
  k = 5: f(5) = 22
  k = 6: f(6) = 44
  f(10) = 547
f(0) = 0
f(1) = 1
f(2) = 1
f(25) = 5162451
f(100000) = 72969348
f(1000000) = 588894068
n below 800 against step 2: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: walk up from the start. A term needs only
// the three before it, so keep three numbers, a = f(k - 3), b = f(k - 2)
// and c = f(k - 1), and slide them along: n steps, no stack, no table.
// Step 2 is kept as the check, for n up to 800.
const MOD = 1000000007;

function nthTerm(n, trace = false) {
  if (n < 3) return [0, 1, 1][n];
  let [a, b, c] = [0, 1, 1];
  for (let k = 3; k <= n; k++) {
    [a, b, c] = [b, c, (a + b + c + k) % MOD];
    if (trace && k < 7) console.log(`  k = ${k}: f(${k}) = ${c}`);
  }
  return c;
}

function f(n, memo) {
  if (memo.has(n)) return memo.get(n);
  let result;
  if (n === 0) result = 0;
  else if (n < 3) result = 1;
  else {
    const before = f(n - 1, memo) + f(n - 2, memo) + f(n - 3, memo);
    result = (before + n) % MOD;
  }
  memo.set(n, result);
  return result;
}

console.log("the first terms:");
console.log("  f(10) =", nthTerm(10, true));
for (const n of [0, 1, 2, 25, 1e5, 1e6]) {
  console.log(`f(${n}) = ${nthTerm(n)}`);
}
const memo = new Map();
let wrong = 0;
for (let n = 0; n < 800; n++) if (nthTerm(n) !== f(n, memo)) wrong++;
console.log("n below 800 against step 2:", wrong, "wrong");
```

```text
the first terms:
  k = 3: f(3) = 5
  k = 4: f(4) = 11
  k = 5: f(5) = 22
  k = 6: f(6) = 44
  f(10) = 547
f(0) = 0
f(1) = 1
f(2) = 1
f(25) = 5162451
f(100000) = 72969348
f(1000000) = 588894068
n below 800 against step 2: 0 wrong
```

````

The first terms are 5, 11, 22, 44, ... and f(10) is 547. f(10⁶) is 588,894,068, found in a million steps and three numbers of memory. The check is step 2 for n below 800.

## Find Fibonacci - II: n up to 10¹⁸

Find Fibonacci - II asks for the nth Fibonacci number, `F(0) = 0`, `F(1) = 1`, `F(n) = F(n - 1) + F(n - 2)`, modulo 10⁹ + 7, for n up to **10¹⁸**. (Wikipedia gives the same recurrence; these are the numbers of the stairs of the puzzle, shifted by one.)

### By hand

What is F(10)?

<details>
<summary>Answer</summary>

The terms are 0, 1, 1, 2, 3, 5, 8, 13, 21, 34, **55**.

</details>

### Step 1: the rule as it stands

<!-- play: fib-repeats -->
````carousel

```python
# Step 1, the slow way: Find Fibonacci - II. F(0) = 0, F(1) = 1, and
# F(n) = F(n - 1) + F(n - 2): 0, 1, 1, 2, 3, 5, 8, ... Return F(n) modulo
# 1,000,000,007, for n up to 10^18. The rule as it stands is a recursion
# with two calls. We count the calls.
MOD = 10**9 + 7
calls = 0


def fib(n):
    global calls
    calls += 1
    if n < 2:
        return n
    return (fib(n - 1) + fib(n - 2)) % MOD


print("the first terms:", [fib(n) for n in range(12)])
for n in (10, 20, 25):
    calls = 0
    print(f"F({n}) = {fib(n)}, {calls} calls")
print("n = 10^18: about 1.6^(10^18) calls")
```

```text
the first terms: [0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89]
F(10) = 55, 177 calls
F(20) = 6765, 21891 calls
F(25) = 75025, 242785 calls
n = 10^18: about 1.6^(10^18) calls
```

<!-- slide -->

```javascript
// Step 1, the slow way: Find Fibonacci - II. F(0) = 0, F(1) = 1, and
// F(n) = F(n - 1) + F(n - 2): 0, 1, 1, 2, 3, 5, 8, ... Return F(n) modulo
// 1,000,000,007, for n up to 10^18. The rule as it stands is a recursion
// with two calls. We count the calls.
const MOD = 1000000007;
let calls = 0;

function fib(n) {
  calls += 1;
  if (n < 2) return n;
  return (fib(n - 1) + fib(n - 2)) % MOD;
}

const first = Array.from({ length: 12 }, (_, n) => fib(n));
console.log("the first terms: [" + first.join(", ") + "]");
for (const n of [10, 20, 25]) {
  calls = 0;
  console.log(`F(${n}) = ${fib(n)}, ${calls} calls`);
}
console.log("n = 10^18: about 1.6^(10^18) calls");
```

```text
the first terms: [0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89]
F(10) = 55, 177 calls
F(20) = 6765, 21891 calls
F(25) = 75025, 242785 calls
n = 10^18: about 1.6^(10^18) calls
```

````

F(10) makes 177 calls, F(20) makes 21,891 and F(25) makes 242,785: the number of calls grows as fast as the numbers do, about 1.6 times for each n. For n = 10¹⁸ the number of calls is beyond counting.

### Step 2: ask for two terms at once

F(n) needs F(n − 1) and F(n − 2), and F(n − 1) needs F(n − 2) again. Let the recursion return a **pair**, `(F(n), F(n + 1))`. The pair for n comes from the pair for n − 1 with one addition: `(F(n - 1), F(n))` becomes `(F(n), F(n - 1) + F(n))`. One call for each n.

````carousel

```python
# Step 2: ask for two terms at once. F(n) needs F(n - 1) and F(n - 2), and
# F(n - 1) needs F(n - 2) again. Let the recursion return the pair
# (F(n), F(n + 1)). Then the pair for n comes from the pair for n - 1 with
# one addition: (F(n - 1), F(n)) becomes (F(n), F(n - 1) + F(n)). One call
# for each n, so n + 1 calls, and a stack n deep. Step 1 is the check.
MOD = 10**9 + 7
calls = 0


def fib_pair(n):
    global calls
    calls += 1
    if n == 0:
        return 0, 1
    a, b = fib_pair(n - 1)
    return b, (a + b) % MOD


def fib(n):
    return n if n < 2 else (fib(n - 1) + fib(n - 2)) % MOD


print("pairs (F(n), F(n + 1)) for n = 0 to 6:",
      [fib_pair(n) for n in range(7)])
for n in (10, 500):
    calls = 0
    print(f"F({n}) = {fib_pair(n)[0]}, {calls} calls")
print("n = 10^18: 10^18 calls, and a stack 10^18 deep")
wrong = sum(fib_pair(n)[0] != fib(n) for n in range(0, 21))
print("n up to 20 against step 1:", wrong, "wrong")
```

```text
pairs (F(n), F(n + 1)) for n = 0 to 6: [(0, 1), (1, 1), (1, 2), (2, 3), (3, 5), (5, 8), (8, 13)]
F(10) = 55, 11 calls
F(500) = 550656477, 501 calls
n = 10^18: 10^18 calls, and a stack 10^18 deep
n up to 20 against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2: ask for two terms at once. F(n) needs F(n - 1) and F(n - 2), and
// F(n - 1) needs F(n - 2) again. Let the recursion return the pair
// (F(n), F(n + 1)). Then the pair for n comes from the pair for n - 1 with
// one addition: (F(n - 1), F(n)) becomes (F(n), F(n - 1) + F(n)). One call
// for each n, so n + 1 calls, and a stack n deep. Step 1 is the check.
const MOD = 1000000007;
let calls = 0;

function fibPair(n) {
  calls += 1;
  if (n === 0) return [0, 1];
  const [a, b] = fibPair(n - 1);
  return [b, (a + b) % MOD];
}

const fib = (n) => (n < 2 ? n : (fib(n - 1) + fib(n - 2)) % MOD);

const pairs = [];
for (let n = 0; n < 7; n++) pairs.push(`(${fibPair(n).join(", ")})`);
console.log("pairs (F(n), F(n + 1)) for n = 0 to 6:",
  "[" + pairs.join(", ") + "]");
for (const n of [10, 500]) {
  calls = 0;
  console.log(`F(${n}) = ${fibPair(n)[0]}, ${calls} calls`);
}
console.log("n = 10^18: 10^18 calls, and a stack 10^18 deep");
let wrong = 0;
for (let n = 0; n <= 20; n++) if (fibPair(n)[0] !== fib(n)) wrong++;
console.log("n up to 20 against step 1:", wrong, "wrong");
```

```text
pairs (F(n), F(n + 1)) for n = 0 to 6: [(0, 1), (1, 1), (1, 2), (2, 3), (3, 5), (5, 8), (8, 13)]
F(10) = 55, 11 calls
F(500) = 550656477, 501 calls
n = 10^18: 10^18 calls, and a stack 10^18 deep
n up to 20 against step 1: 0 wrong
```

````

The pairs for 0 to 6 are (0, 1), (1, 1), (1, 2), (2, 3), (3, 5), (5, 8), (8, 13). F(500) takes 501 calls. For n = 10¹⁸ it would take 10¹⁸ calls and a stack as deep: still too slow. The check is step 1 for n up to 20.

### Step 3: halve n

Wikipedia gives identities that double n: `F(2k) = F(k) * (F(k + 1) + F(k - 1))` and `F(2k - 1) = F(k)² + F(k - 1)²`, which with k moved up by one is `F(2k + 1) = F(k + 1)² + F(k)²`. With `F(k - 1) = F(k + 1) - F(k)`, if the pair `(a, b) = (F(k), F(k + 1))` is known, then `F(2k) = a * (2b - a)` and `F(2k + 1) = a² + b²`. And the pair for 2k + 1 is one more addition. So the pair for n comes from the pair for **n // 2**, just as `x^n` comes from `x^(n // 2)`: about log₂ n calls. Wikipedia says these identities compute Fibonacci numbers recursively in O(log n) arithmetic operations.

<!-- play: fib-doubling -->
````carousel

```python
# Step 3, the finished version: halve n, as the power function does. If the
# pair (a, b) = (F(k), F(k + 1)) is known, then the pair for 2k is
#   F(2k)     = a * (2 * b - a)
#   F(2k + 1) = a * a + b * b
# (these come from squaring the matrix of Fibonacci), and the pair for
# 2k + 1 is one more addition. So the pair for n comes from the pair for
# n // 2: about log2(n) calls, 61 for n = 10^18. Step 2 is the check.
MOD = 10**9 + 7
calls = 0


def fib_pair(n):
    global calls
    calls += 1
    if n == 0:
        return 0, 1
    a, b = fib_pair(n // 2)
    c = a * ((2 * b - a) % MOD) % MOD
    d = (a * a + b * b) % MOD
    if n % 2 == 0:
        return c, d
    return d, (c + d) % MOD


def fib_pair_slow(n):
    a, b = 0, 1
    for _ in range(n):
        a, b = b, (a + b) % MOD
    return a, b


for n in (10, 90, 10**6, 10**18):
    calls = 0
    print(f"F({n}) = {fib_pair(n)[0]}, {calls} calls")
wrong = sum(fib_pair(n) != fib_pair_slow(n) for n in range(0, 600))
wrong += sum(fib_pair(n) != fib_pair_slow(n) for n in (10**5, 123457))
print("n below 600, 10^5 and 123457 against step 2:", wrong, "wrong")
```

```text
F(10) = 55, 5 calls
F(90) = 210345902, 8 calls
F(1000000) = 918091266, 21 calls
F(1000000000000000000) = 209783453, 61 calls
n below 600, 10^5 and 123457 against step 2: 0 wrong
```

<!-- slide -->

```javascript
// Step 3, the finished version: halve n, as the power function does. If the
// pair (a, b) = (F(k), F(k + 1)) is known, then the pair for 2k is
//   F(2k)     = a * (2 * b - a)
//   F(2k + 1) = a * a + b * b
// (these come from squaring the matrix of Fibonacci), and the pair for
// 2k + 1 is one more addition. So the pair for n comes from the pair for
// n // 2: about log2(n) calls, 61 for n = 10^18. Step 2 is the check.
// (BigInt: the products reach 10^18 and n reaches 10^18.)
const MOD = 1000000007n;
let calls = 0;

function fibPair(n) {
  calls += 1;
  if (n === 0n) return [0n, 1n];
  const [a, b] = fibPair(n / 2n);
  const c = (a * (((2n * b - a) % MOD) + MOD)) % MOD;
  const d = (a * a + b * b) % MOD;
  return n % 2n === 0n ? [c, d] : [d, (c + d) % MOD];
}

function fibPairSlow(n) {
  let [a, b] = [0n, 1n];
  for (let i = 0n; i < n; i++) [a, b] = [b, (a + b) % MOD];
  return [a, b];
}

for (const n of [10n, 90n, 10n ** 6n, 10n ** 18n]) {
  calls = 0;
  console.log(`F(${n}) = ${fibPair(n)[0]}, ${calls} calls`);
}
let wrong = 0;
const same = (n) => fibPair(n).join() !== fibPairSlow(n).join();
for (let n = 0n; n < 600n; n++) if (same(n)) wrong++;
for (const n of [100000n, 123457n]) if (same(n)) wrong++;
console.log("n below 600, 10^5 and 123457 against step 2:", wrong, "wrong");
```

```text
F(10) = 55, 5 calls
F(90) = 210345902, 8 calls
F(1000000) = 918091266, 21 calls
F(1000000000000000000) = 209783453, 61 calls
n below 600, 10^5 and 123457 against step 2: 0 wrong
```

````

F(10¹⁸) mod 10⁹ + 7 is 209,783,453, after **61 calls**. F(90) is 2,880,067,194,370,816,120, which is 210,345,902 mod 10⁹ + 7. The check is step 2 for n below 600 and two larger values. (The product `a * (2b - a)` can reach 10¹⁸, so JavaScript uses `BigInt`, and the difference `2b - a` is moved up from a negative remainder before it is multiplied.)

## Print reverse string: before or after the call

[Print reverse string](/practice/code/print-reverse-string/) prints a text backwards on one line, with a recursion in which the print comes after the call. ([Find Factorial!](/practice/code/find-factorial/) is the same shape: `n * factorial(n - 1)` is worked out **after** the call returns, as in lecture 22.)

### By hand

What is `abc` backwards? Which character is printed first?

<details>
<summary>Answer</summary>

**cba**, and the first character printed is **c**, the last one of the text.

</details>

### Step 1: a loop from the last place

````carousel

```python
# Step 1, the slow way: Print reverse string. Print the characters of a
# text backwards, on one line. A loop that walks the indexes from the last
# to the first. We count the characters looked at.
def print_reverse_loop(text):
    out = []
    for i in range(len(text) - 1, -1, -1):
        out.append(text[i])
    print("".join(out))
    return len(text)


for text in ("stressed", "abc", "a b"):
    print(f"{text!r} ->", end=" ")
    print_reverse_loop(text)
print("a text of 400 characters: 400 steps")
```

```text
'stressed' -> desserts
'abc' -> cba
'a b' -> b a
a text of 400 characters: 400 steps
```

<!-- slide -->

```javascript
// Step 1, the slow way: Print reverse string. Print the characters of a
// text backwards, on one line. A loop that walks the indexes from the last
// to the first. We count the characters looked at.
function printReverseLoop(text) {
  const out = [];
  for (let i = text.length - 1; i >= 0; i--) out.push(text[i]);
  return out.join("");
}

for (const text of ["stressed", "abc", "a b"]) {
  console.log(`'${text}' -> ${printReverseLoop(text)}`);
}
console.log("a text of 400 characters: 400 steps");
```

```text
'stressed' -> desserts
'abc' -> cba
'a b' -> b a
a text of 400 characters: 400 steps
```

````

It is right: one step for each character, from the last to the first.

### Step 2: the print comes after the call

Ask for the text from place i on. First call the recursion for place i + 1, which prints the rest backwards, and only **then** print `text[i]`. The base case is i equal to the length of the text, where there is nothing to print. The last character is printed first, because its call is the first to return. The print before the call would print the text in order.

````carousel

```python
# Step 2, the finished version: the print comes after the call. Ask for the
# text from place i on: first print_reverse(text, i + 1), which prints the
# rest backwards, and only then print text[i]. So the last character is
# printed first, as the calls return one by one. The base case is i = the
# length of the text, where there is nothing to print. The trace shows the
# calls going down and the printing on the way back. Step 1 is the check.
def print_reverse(text, i, out, show=False):
    if show:
        print("  " * i + f"call from {i}")
    if i == len(text):
        return
    print_reverse(text, i + 1, out, show)
    out.append(text[i])
    if show:
        print("  " * i + f"print {text[i]!r}")


def reverse_loop(text):
    return "".join(text[i] for i in range(len(text) - 1, -1, -1))


out = []
print_reverse("abc", 0, out, show=True)
print("printed:", "".join(out))
for text in ("stressed", "abc", "a b", "x"):
    out = []
    print_reverse(text, 0, out)
    print(f"{text!r} -> {''.join(out)}")
wrong = 0
for text in ("", "ab", "racecar", "hello, world", "z" * 400,
             "".join(chr(32 + i % 95) for i in range(400))):
    out = []
    print_reverse(text, 0, out)
    wrong += "".join(out) != reverse_loop(text)
print("six texts against step 1:", wrong, "wrong")
```

```text
call from 0
  call from 1
    call from 2
      call from 3
    print 'c'
  print 'b'
print 'a'
printed: cba
'stressed' -> desserts
'abc' -> cba
'a b' -> b a
'x' -> x
six texts against step 1: 0 wrong
```

<!-- slide -->

```javascript
// Step 2, the finished version: the print comes after the call. Ask for the
// text from place i on: first print_reverse(text, i + 1), which prints the
// rest backwards, and only then print text[i]. So the last character is
// printed first, as the calls return one by one. The base case is i = the
// length of the text, where there is nothing to print. The trace shows the
// calls going down and the printing on the way back. Step 1 is the check.
function printReverse(text, i, out, trace = false) {
  if (trace) console.log("  ".repeat(i) + `call from ${i}`);
  if (i === text.length) return;
  printReverse(text, i + 1, out, trace);
  out.push(text[i]);
  if (trace) console.log("  ".repeat(i) + `print '${text[i]}'`);
}

function reverseLoop(text) {
  let result = "";
  for (let i = text.length - 1; i >= 0; i--) result += text[i];
  return result;
}

let out = [];
printReverse("abc", 0, out, true);
console.log("printed:", out.join(""));
for (const text of ["stressed", "abc", "a b", "x"]) {
  out = [];
  printReverse(text, 0, out);
  console.log(`'${text}' -> ${out.join("")}`);
}
let wrong = 0;
let spread = "";
for (let i = 0; i < 400; i++) spread += String.fromCharCode(32 + (i % 95));
for (const text of ["", "ab", "racecar", "hello, world", "z".repeat(400),
  spread]) {
  out = [];
  printReverse(text, 0, out);
  if (out.join("") !== reverseLoop(text)) wrong++;
}
console.log("six texts against step 1:", wrong, "wrong");
```

```text
call from 0
  call from 1
    call from 2
      call from 3
    print 'c'
  print 'b'
print 'a'
printed: cba
'stressed' -> desserts
'abc' -> cba
'a b' -> b a
'x' -> x
six texts against step 1: 0 wrong
```

````

The trace for `abc` shows the calls going down, 0, 1, 2, 3, and the prints coming back: c, b, a. The program uses an index and not a slice: `text[1:]` copies the rest of the text at every call, which makes a text of n characters cost n² characters copied. The check is step 1 for six texts, up to 400 characters (the stack is 401 deep).

## The day's problems

- **Implement Power Function**: `(x ** n) % d` by halving the exponent; on the site already. [Solve it](/practice/code/implement-power-function/).
- **Sum of Digits!**: the sum of the digits as a recursion; on the site already. [Solve it](/practice/code/sum-of-digits/).
- **Is magic?**: the chain of digit sums, or `n % 9 == 1`; on the site already. [Solve it](/practice/code/is-magic/).
- **Another sequence problem**: a rule with three calls, walked up from the start; on the site already. [Solve it](/practice/code/another-sequence-problem/).
- **Find Fibonacci - II** (new): F(n) for n up to 10¹⁸ by doubling. [Solve it](/practice/code/find-fibonacci-ii/).
- **Find Factorial!**: the recursion of lecture 22; on the site already. [Solve it](/practice/code/find-factorial/).
- **Print reverse string**: a print after the call; on the site already. [Solve it](/practice/code/print-reverse-string/).

## Which tool?

| The problem says | Use | Cost |
|---|---|---|
| `x^n mod d`, n large | halve the exponent | about log₂ n calls |
| the digits of a number | `n % 10` and `n // 10` | one call per digit |
| a chain of digit sums | `n % 9` | O(1) |
| a rule with several calls and small arguments | a table of answers, or a loop up from the start | n calls, or n steps |
| the nth term of a rule that needs the last k terms | k variables that slide along | n steps, O(k) memory |
| the nth Fibonacci number, n very large | the pair `(F(n), F(n + 1))` and doubling | about log₂ n calls |
| print in reverse | the print after the call | one call per item |

## A recipe

1. **Write the rule as it stands, with its base case**, and count the calls: the base case stops it, and the calls are the cost.
2. **Make sure each call is closer to the base case** (`n - 1`, `n // 2`), and that the answer of the call is used.
3. **Look for the same call asked twice:** keep the answers (a table), or walk up from the base case.
4. **Look for a call that can ask for half:** powers and Fibonacci numbers do, and then n costs log n.
5. **Return a pair** when two answers are needed together.
6. **Ask if the answer has a closed form:** a remainder, a formula, a bit trick.
7. **Check against the slow way** on many small inputs.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| The base case of the power | `n == 0` returns `1 % d` | returning 1: for d = 1 the answer is 0 |
| Asking for the half | one call, kept in a variable and squared | two calls `power(x, n // 2) * power(x, n // 2)`: the calls double at each level, n in all |
| A negative base | `%` in Python; moved up from a negative remainder in other languages | using the negative remainder as it is |
| The digit sum of 0 | 0, the base case | a base case of 1 or a one-digit test that skips 0 |
| Is magic | `n % 9 == 1`, for n above 0 | `n % 9 == 0` or `digit_sum == 1` for numbers that are multiples of 9: their digit is 9, not 0 |
| The three-call rule | a table or a loop | the rule as written: 1.84ⁿ calls |
| A deep recursion | a loop, or a recursion that halves | n = 10⁶ calls deep: the stack overflows |
| `2 * b - a` in Fibonacci doubling | moved up from a negative remainder before multiplying | multiplying a negative remainder |
| The reverse print | after the call, with an index | before the call (prints in order), or slicing at each call (copies n² characters) |
| The products near 10¹⁸ | `BigInt` in JavaScript | plain numbers: they lose exactness above 2⁵³ |

## Cheat sheet

| When you see | Think |
|---|---|
| "compute x to the n mod d" | halve the exponent |
| "sum of the digits", "reverse the digits" | `n % 10` and `n // 10` |
| "repeat until one digit is left" | `n % 9` |
| "f(n) in terms of f(n-1), f(n-2), ..." | table, or a loop with k variables |
| "the nth Fibonacci number, n up to 10¹⁸" | a pair, and doubling |
| "print backwards using recursion" | print after the call |

```mermaid
flowchart TD
  Q["A rule written<br>in terms of itself"] --> C["Count the calls<br>it makes"]
  C --> R{"Same call asked twice?"}
  R -->|"yes"| M["Keep the answers,<br>or walk up from the base"]
  R -->|"no"| H{"Can a call ask for half?"}
  M --> H
  H -->|"yes"| L["Halve n: about log n calls"]
  H -->|"no"| F{"A closed form?"}
  F -->|"yes"| X["Use the formula"]
  F -->|"no"| D["Keep the recursion"]
```

## Real-world examples

- **Cryptography.** RSA computes `x^e mod n` by squaring, and Wikipedia's example of exponentiation by squaring takes 27 multiplications for an exponent of 722,341; the numbers stay small because the remainder is taken at each step.
- **Check digits.** The remainder mod 9 of a number is the remainder of its digit sum, which was used by hand to check sums and products (casting out nines); the same idea is why a transposed pair of digits is not caught by a mod-9 check.
- **Memoization in practice.** Any function with overlapping calls, a dynamic programming table or a cache in a program that computes the same sub-results many times, is the table of step 2, and the loop of step 3 is the bottom-up form.
- **Matrix and sequence libraries.** Fast Fibonacci and other linear recurrences with huge n use exponentiation by squaring on a matrix, and doubling is its special case; the growth rate of the numbers is the golden ratio, about 1.618 for each n (Wikipedia).
- **Stacks and reversal.** Undoing a list of actions in the opposite order, or printing a path from the end to the start, is a recursion with the work after the call: the call stack holds the items until they are needed in reverse.

## Practice

### 1. The power by hand

Compute `power(2, 13, 1000)` by halving the exponent. What are the answers on the way back?

<details>
<summary>Answer</summary>

n goes 13, 6, 3, 1, 0. Back up: n = 0: 1. n = 1: 1 × 1 = 1, times 2 = 2. n = 3: 2 × 2 = 4, times 2 = 8. n = 6: 8 × 8 = 64. n = 13: 64 × 64 = 4,096 → 96, times 2 = **192**. (2¹³ = 8,192.)

</details>

### 2. Count the calls

How many calls does `power(x, 1000, d)` make?

<details>
<summary>Answer</summary>

The exponents are 1000, 500, 250, 125, 62, 31, 15, 7, 3, 1, 0: **11** calls, one more than the number of bits of 1000 (10).

</details>

### 3. Digits

Trace `digit_sum(4056)`. How many calls?

<details>
<summary>Answer</summary>

4056 → 6 + digit_sum(405); 405 → 5 + digit_sum(40); 40 → 0 + digit_sum(4); 4 → 4 + digit_sum(0); 0 → 0. The answers back: 0, 4, 4, 9, 15. **15**, in **5** calls.

</details>

### 4. Is it magic?

Is 5555 magic? Is 1,000,000,000?

<details>
<summary>Answer</summary>

5555 % 9 = 2 (5 + 5 + 5 + 5 = 20, 2 + 0 = 2): the chain ends in 2, **not** magic. 10⁹ % 9 = 1 (the digit sum is 1): **magic**.

</details>

### 5. The three-call rule

What is f(6) in the sequence f(n) = f(n − 1) + f(n − 2) + f(n − 3) + n?

<details>
<summary>Answer</summary>

f(3) = 5, f(4) = 11, f(5) = 22, so f(6) = 22 + 11 + 5 + 6 = **44**.

</details>

### 6. Doubling by hand

The pair for 5 is (F(5), F(6)) = (5, 8). What are F(10) and F(11)?

<details>
<summary>Answer</summary>

F(10) = a × (2b − a) = 5 × (16 − 5) = 5 × 11 = **55**. F(11) = a² + b² = 25 + 64 = **89**.

</details>

### 7. Before the call

What does `print_reverse` print for `abc` if the print is moved **before** the recursive call?

<details>
<summary>Answer</summary>

**abc**: each call prints its character and then asks for the rest, so the text comes out in order.

</details>

### 8. Find the bug

A power function computes the half twice, `power(x, n // 2, d) * power(x, n // 2, d) % d`. How many calls does it make for n = 8, and what does it cost in general?

<details>
<summary>Answer</summary>

Each call makes two calls for the half: the calls double at every level, 1, 2, 4, 8 on the levels for the exponents 8, 4, 2, 1, and then 16 for the exponent 0: 31 calls. In general the number of calls is proportional to n: no better than multiplying n times. The half must be asked for **once** and kept.

</details>

## Project: a recursion lab

1. Write `power`, `digit_sum`, `is_magic`, `nth_term` and `fib` as recursions, count the calls of each for several n, and compare them with the loops.
2. Write the iterative `power` (a loop over the bits of n, squaring the base) and show it gives the same answers as the recursion.
3. Write `fib` with a 2 × 2 matrix raised to the power n by halving, and check it against the doubling version for n up to 10⁴.
4. Write `nth_term` for the rule of Another sequence problem for n up to 10¹⁸, with a 4 × 4 matrix (the terms f(k), f(k − 1), f(k − 2) and the number k).
5. Count the ways to climb n stairs with steps of 1, 2 or 3, with a table and then with three variables, and compare with the three-call recursion.
6. Write `digital_root(n)` with the loop and with `1 + (n - 1) % 9`, and check them for every n up to 10⁶.
7. A challenge: the Fibonacci numbers modulo m repeat (the Pisano period); find the period for m = 10 by walking the pairs until `(0, 1)` comes back.
8. A challenge: print a linked list backwards with a recursion, and with an explicit stack.

## Interview questions

> [!interview] "Compute `x^n mod d` for n up to 10¹⁸."
> Halve the exponent: `x^n` is the square of `x^(n // 2)`, times x when n is odd, with the remainder taken at each step and the base case `n = 0` giving `1 % d`. About log₂ n calls, 61 for 10¹⁸. Ask for the half once and keep it.

> [!interview] "How many calls does the naive recursive Fibonacci make, and how do you fix it?"
> About 1.6ⁿ (242,785 for n = 25). Keep the answers (a table: about 2n calls), or walk up with two variables (n steps, O(1) memory), or, for a huge n, return the pair `(F(n), F(n + 1))` and halve n: about log₂ n calls.

> [!interview] "How do you find the nth Fibonacci number for n = 10¹⁸ (mod a prime)?"
> Fast doubling: with the pair `(a, b) = (F(k), F(k + 1))`, `F(2k) = a(2b − a)` and `F(2k + 1) = a² + b²`; the pair for n comes from the pair for `n // 2`, with one more addition when n is odd. Or the matrix `[[1, 1], [1, 0]]` to the power n by squaring. O(log n) arithmetic operations.

> [!interview] "Is a number magic: do repeated digit sums end in 1?"
> A digit sum keeps the remainder mod 9, because 10 ≡ 1 (mod 9). So the single digit it ends in is `1 + (n − 1) % 9`, and the number is magic exactly when `n % 9 == 1`. O(1), against a chain of a few rounds.

> [!interview] "What is the difference between printing before and after the recursive call?"
> Before: the items come out in order, as the calls go down. After: they come out in reverse order, as the calls return, because the last call returns first. The call stack holds the items in between, one frame each, so the depth is the length of the list.

## Quiz

1. How many calls does `power(x, 100, d)` make, halving the exponent?
   - A) 8
   - B) 7
   - C) 100
   - D) 101
2. What is `digit_sum(305)`?
   - A) 8
   - B) 35
   - C) 305
   - D) 5
3. Which of these numbers is magic?
   - A) 99
   - B) 55
   - C) 29
   - D) 36
4. Why does memoization turn the 1.84ⁿ calls of the three-call rule into about 3n calls?
   - A) The numbers get smaller
   - B) The recursion is replaced by a loop
   - C) The base case is reached sooner
   - D) Each term is worked out once, and looked up the other times
5. Given the pair (F(4), F(5)) = (3, 5), what is F(8)?
   - A) 13
   - B) 21
   - C) 34
   - D) 55
6. A recursion prints its argument after the recursive call. In which order are the items printed?
   - A) At random
   - B) Sorted
   - C) In reverse
   - D) In order

<details>
<summary>Show Answer Key</summary>

1. **A**: the exponents are 100, 50, 25, 12, 6, 3, 1, 0: **8** calls.
2. **A**: 3 + 0 + 5 = 8.
3. **B**: 55 → 10 → 1. (99 → 18 → 9, 29 → 11 → 2 and 36 → 9 end in other digits: 99 % 9 = 0, 29 % 9 = 2 and 36 % 9 = 0.)
4. **D**: the table stores each answer the first time, so every term is worked out once and then looked up.
5. **B**: F(8) = a(2b − a) = 3 × (10 − 3) = 21.
6. **C**: the last call returns first, so the last item is printed first.

</details>

For more practice, take the full quiz set [Recursion: halving, digits, sequences and Fibonacci](/practice/quiz/recursion-halving-digits-sequences-and-fibonacci/) (16 questions).

## Glossary

- **Base case:** the input a recursion answers directly, so that it stops.
- **Recursive case:** the part that calls the function on something smaller.
- **Memoization:** keeping each answer the first time it is worked out, so that a repeated call is a look-up.
- **Exponentiation by squaring:** computing `x^n` from `x^(n // 2)`, squared, in about log₂ n steps.
- **Digital root:** the single digit reached by adding the digits again and again; for n above 0 it is `1 + (n - 1) % 9`.
- **Fast doubling:** finding `F(n)` from the pair `(F(k), F(k + 1))` for `k = n // 2`, with `F(2k) = F(k)(2F(k + 1) − F(k))` and `F(2k + 1) = F(k)² + F(k + 1)²`.
- **Call stack:** the frames of the calls that are waiting for an answer; its depth is the memory a recursion needs.

## Practice problems for this lecture

The problem map sets 7 coding problems for this lecture's day. Six are on the site already and one is new:

| Problem | Level | |
|---|---|---|
| Implement Power Function: `(x ** n) % d` | Beginner | [Solve it now](/practice/code/implement-power-function/) |
| Sum of Digits!: the digit sum as a recursion | Beginner | [Solve it now](/practice/code/sum-of-digits/) |
| Is magic?: the chain of digit sums | Beginner | [Solve it now](/practice/code/is-magic/) |
| Another sequence problem: three terms and n | Beginner | [Solve it now](/practice/code/another-sequence-problem/) |
| Find Fibonacci - II: F(n) for n up to 10¹⁸ | Intermediate | [Solve it now](/practice/code/find-fibonacci-ii/) |
| Find Factorial!: n factorial as a recursion | Beginner | [Solve it now](/practice/code/find-factorial/) |
| Print reverse string: the print after the call | Beginner | [Solve it now](/practice/code/print-reverse-string/) |

The tests check the answers, not the method. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Recursion: halving, digits, sequences and Fibonacci](/practice/quiz/recursion-halving-digits-sequences-and-fibonacci/) (16 questions).

## Go deeper on the site

- [Recursion 1](../../03-problem-solving-foundations-2/06-recursion-1/README.md): the call stack, the base case, and recursion on numbers and nested data
- [Recursion 2](../../03-problem-solving-foundations-2/07-recursion-2/README.md): peeling and halving, the power function, the magic number and the cost of a recursion
- [Recursion 3](../../03-problem-solving-foundations-2/08-recursion-3/README.md): recurrences and recursion trees, and the sequence with three terms
- [Maths: Modular Arithmetic](../04-maths-modular-arithmetic/README.md): remainders, fast power and 10⁹ + 7
- [Recursion 2](../11-recursion-2/README.md) (the next lecture): Tower of Hanoi, the Gray code and the kth symbol, each ending in a bit formula
- The [problem map](/practice/problem-map/#lecture-40): this lecture's place in the program

## Further reading & sources

- [Exponentiation by squaring](https://en.wikipedia.org/wiki/Exponentiation_by_squaring) (Wikipedia) - the base is squared and the exponent halved, an odd exponent peels off one factor, the method needs at most about log₂ n multiplications against n − 1 for the trivial one, and with a modulus all the numbers stay within a machine word.
- [Fibonacci sequence](https://en.wikipedia.org/wiki/Fibonacci_sequence) (Wikipedia) - F₀ = 0, F₁ = 1, Fₙ = Fₙ₋₁ + Fₙ₋₂; the doubling identity F₂ₙ = Fₙ(Fₙ₊₁ + Fₙ₋₁) and the identity F₂ₙ₋₁ = Fₙ² + Fₙ₋₁², which give a recursive computation in O(log n) arithmetic operations; the ratio of consecutive terms tends to the golden ratio.
- [Digital root](https://en.wikipedia.org/wiki/Digital_root) (Wikipedia) - the single digit reached by summing digits again and again; in base 10 it is `1 + ((n − 1) mod 9)` for n above 0, because 10 ≡ 1 (mod 9).

## Next
