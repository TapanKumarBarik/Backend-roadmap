# Stacks 2

<!-- hero: stack -->
**Track 05: Advanced DSA 2 · Lecture 57 of 182 · Day 58** · Prerequisites: [Stacks 1](../12-stacks-1/README.md) (lecture 56): push, pop, the top, and comparing a new item with the top; the stack of what is still open

> [!sixty]
> 1. **Postfix needs no brackets:** each operator applies to the two most recent results, so a stack of numbers evaluates it in one pass. For 2,000 numbers and 1,999 plus signs, finding the first operator again and again looks at 2,000,999 tokens; the stack takes 3,999 steps.
> 2. **Infix to postfix: the letters go out at once, the operators wait on a stack** until something binds less tightly. Splitting at the loosest operator again and again takes 159,999 looks for 799 characters; the stack reads each character once.
> 3. **A monotonic stack keeps what is still waiting, in order:** a new value pops everything it beats, and each of those finds its answer in that moment. Each value is pushed once and popped at most once, so Next Greater takes 3,000 steps for 3,000 values where looking right takes 4,498,500.
> 4. **A popped bar knows both its borders:** the bar that pops it is the first lower one on the right, and the bar below it is the first lower one on the left. That gives the Largest Rectangle in one pass (3,998,000 steps stretching every bar against one pass), and a matrix is a histogram for every row.
> 5. **Count each element's subarrays instead of listing them:** an element is the largest in `(i - left) * (right - i)` subarrays, and the smallest values come from the same function on the negated list. For 2,000 values that is 2 passes against 2,001,000 subarrays.

## Roadmap

The last lecture used the stack to remember what is still **open**. This one uses it to remember what is still **waiting**: an operator that cannot be applied yet, a value that has not found a greater one, a bar that has not met a lower one. Each problem is taught the same way as before: **by hand**, then **the slow way** with its cost counted, then **one change at a time**, each version checked against the one before on random inputs.

The map lists eight problems for this day. [Double Character Trouble](/practice/code/double-character-trouble/) was taught in the last lecture. Seven are new: [Evaluate Expression](/practice/code/evaluate-expression/), [Infix to Postfix](/practice/code/infix-to-postfix/), [Next Greater](/practice/code/next-greater/), [Nearest Smaller Element](/practice/code/nearest-smaller-element/), [Largest Rectangle in Histogram](/practice/code/largest-rectangle-in-histogram/), [MAX and MIN](/practice/code/max-and-min-of-all-subarrays/) and [Maximum Rectangle](/practice/code/maximum-rectangle/). The map gives a one-line description of each and not its statement, so the statements on the site are our own: the expression is a list of tokens whose division truncates toward zero, the infix string has one-letter operands and the operators `+ - * / ^`, the nearest smaller element is the nearest one on the **left**, and MAX and MIN is the sum of `(max - min)` over all subarrays, modulo `1_000_000_007`.

After this lecture you will be able to:

- evaluate a postfix expression with a stack, with the two traps (the order of the operands, and the rounding of a division)
- convert infix to postfix with a stack of operators, with precedence, left and right association, and brackets
- write the monotonic stack, and use it for the next greater and the nearest smaller value
- find the largest rectangle in a histogram in one pass, and use it on every row of a matrix
- count, for each element, the subarrays in which it is the largest, and sum the maxima and the minima

> [!key] A stack keeps **what is waiting**. A **monotonic** stack keeps it in order (the values only go one way from the bottom to the top), so a new value pops exactly the ones it settles, and each of those gets its answer **at the moment it is popped**. Every item is pushed once and popped at most once, so the whole pass is O(n). Each problem is checked on the shortest inputs (empty, one item, equal values, everything in one order), where the stack is empty or nothing is ever popped.

## A puzzle: looking right

Four people stand in a row, from left to right, with heights 4, 5, 2 and 10. Each looks to the **right** and says the height of the **first person taller** than them, or "none". What does each say?

<details>
<summary>Answer</summary>

**5, 10, 10, none.** The 4 sees the 5 at once. The 5 has to look past the 2 to the 10. The 2 sees the 10, and the 10 sees nobody taller. The 2 and the 5 both end up with the 10: when the 10 arrives it answers **everyone who is still waiting and is shorter than it**. That is the idea of the third problem of the day.

</details>

## Evaluate Expression: the operands are the last two results

[Evaluate Expression](/practice/code/evaluate-expression/): evaluate an expression in **Reverse Polish Notation**, where each operator comes **after** its two operands: `2 1 + 3 *` is `(2 + 1) * 3`. Division truncates toward zero.

### By hand

What is `2 1 + 3 *`, and what is `7 2 -` against `2 7 -`?

<details>
<summary>Answer</summary>

`2 1 + 3 *` is **9**: `2 1 +` is 3, then `3 3 *` is 9. `7 2 -` is **5** and `2 7 -` is **-5**: the first number is the left operand.

</details>

### Step 1: reduce the first operator

Find the first operator, apply it to the two numbers before it, replace the three tokens by the result, and start again from the front. `looks` counts the tokens passed over to find an operator.

````carousel

```python
def apply(op, a, b):
    if op == "+":
        return a + b
    if op == "-":
        return a - b
    if op == "*":
        return a * b
    q = abs(a) // abs(b)
    return q if (a < 0) == (b < 0) else -q


def rpn_slow(tokens):
    items = list(tokens)
    looks = 0
    while len(items) > 1:
        i = 0
        while items[i] not in ("+", "-", "*", "/"):
            i += 1
            looks += 1
        value = apply(items[i], int(items[i - 2]), int(items[i - 1]))
        items[i - 2:i + 1] = [str(value)]
    return int(items[0]), looks


print(rpn_slow(["2", "1", "+", "3", "*"]))
print(rpn_slow(["4", "13", "5", "/", "+"]))
print(rpn_slow("10 6 9 3 + -11 * / * 17 + 5 +".split()))
print(rpn_slow(["1"] * 2000 + ["+"] * 1999))
```

```text
(9, 4)
(6, 5)
(22, 17)
(2000, 2000999)
```

<!-- slide -->

```javascript
function apply(op, a, b) {
  if (op === "+") return a + b;
  if (op === "-") return a - b;
  if (op === "*") return a * b;
  return (a / b) | 0;
}

function rpnSlow(tokens) {
  const items = tokens.slice();
  let looks = 0;
  while (items.length > 1) {
    let i = 0;
    while (!["+", "-", "*", "/"].includes(items[i])) {
      i++;
      looks++;
    }
    const a = Number(items[i - 2]), b = Number(items[i - 1]);
    const value = apply(items[i], a, b);
    items.splice(i - 2, 3, String(value));
  }
  return [Number(items[0]), looks];
}

const show = ([value, looks]) => console.log(`(${value}, ${looks})`);
show(rpnSlow(["2", "1", "+", "3", "*"]));
show(rpnSlow(["4", "13", "5", "/", "+"]));
show(rpnSlow("10 6 9 3 + -11 * / * 17 + 5 +".split(" ")));
show(rpnSlow([...Array(2000).fill("1"), ...Array(1999).fill("+")]));
```

```text
(9, 4)
(6, 5)
(22, 17)
(2000, 2000999)
```

````

The three examples give 9, 6 and 22 (the third is `10 6 9 3 + -11 * / * 17 + 5 +`). But every round searches again from the front: 2,000 numbers followed by 1,999 plus signs make **2,000,999 looks**, growing with the square of the length.

### Step 2: a stack of numbers

The operands of an operator are **the two most recent results that are not used yet**, which is a stack. Push every number. An operator **pops twice, applies itself and pushes the result**: a finished sub-expression is one number on the stack. At the end one number is left. Two traps: the first number popped is the **right** operand (`b = pop()`, then `a = pop()`), and Python's `//` floors, so `-7 // 2` is `-4` where the problem wants `-3`: divide the absolute values and put the sign back.

````carousel

```python
def apply(op, a, b):
    if op == "+":
        return a + b
    if op == "-":
        return a - b
    if op == "*":
        return a * b
    q = abs(a) // abs(b)
    return q if (a < 0) == (b < 0) else -q


def rpn(tokens):
    stack = []
    for t in tokens:
        if t in ("+", "-", "*", "/"):
            b = stack.pop()
            a = stack.pop()
            stack.append(apply(t, a, b))
        else:
            stack.append(int(t))
    return stack[0]


x = 4


def rnd(n):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % n


def make(depth):
    if depth == 0 or rnd(4) == 0:
        v = rnd(19) - 9
        return [str(v)], v
    left, lv = make(depth - 1)
    right, rv = make(depth - 1)
    op = "+-*/"[rnd(4)]
    if op == "/" and rv == 0:
        op = "+"
    return left + right + [op], apply(op, lv, rv)


print(rpn(["2", "1", "+", "3", "*"]))
print(rpn(["4", "13", "5", "/", "+"]))
print(rpn("10 6 9 3 + -11 * / * 17 + 5 +".split()))
print(rpn(["-7", "2", "/"]), rpn(["7", "-2", "/"]), -7 // 2)
wrong = 0
for _ in range(300):
    tokens, value = make(3)
    wrong += rpn(tokens) != value
print(300, "expressions,", wrong, "wrong")
big = ["1"] * 2000 + ["+"] * 1999
print(rpn(big), len(big))
```

```text
9
6
22
-3 -3 -4
300 expressions, 0 wrong
2000 3999
```

<!-- slide -->

```javascript
function apply(op, a, b) {
  if (op === "+") return a + b;
  if (op === "-") return a - b;
  if (op === "*") return a * b;
  return (a / b) | 0;
}

function rpn(tokens) {
  const stack = [];
  for (const t of tokens) {
    if (["+", "-", "*", "/"].includes(t)) {
      const b = stack.pop();
      const a = stack.pop();
      stack.push(apply(t, a, b));
    } else {
      stack.push(Number(t));
    }
  }
  return stack[0];
}

let x = 4;
function rnd(n) {
  x = (x * 7919 + 13) % 1000003;
  return x % n;
}

function make(depth) {
  if (depth === 0 || rnd(4) === 0) {
    const v = rnd(19) - 9;
    return [[String(v)], v];
  }
  const [left, lv] = make(depth - 1);
  const [right, rv] = make(depth - 1);
  let op = "+-*/"[rnd(4)];
  if (op === "/" && rv === 0) op = "+";
  return [[...left, ...right, op], apply(op, lv, rv)];
}

console.log(rpn(["2", "1", "+", "3", "*"]));
console.log(rpn(["4", "13", "5", "/", "+"]));
console.log(rpn("10 6 9 3 + -11 * / * 17 + 5 +".split(" ")));
console.log(rpn(["-7", "2", "/"]), rpn(["7", "-2", "/"]),
            Math.floor(-7 / 2));
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const [tokens, value] = make(3);
  wrong += rpn(tokens) !== value ? 1 : 0;
}
console.log(300, "expressions,", wrong, "wrong");
const big = [...Array(2000).fill("1"), ...Array(1999).fill("+")];
console.log(rpn(big), big.length);
```

```text
9
6
22
-3 -3 -4
300 expressions, 0 wrong
2000 3999
```

````

The fourth line shows the trap: `-7 / 2` and `7 / -2` give -3, and `-7 // 2` gives -4. Checked against the values of 300 random expression trees: **0 wrong**. The list of 3,999 tokens is evaluated in **3,999 steps**, against 2,000,999 looks.

## Infix to Postfix: the operators wait

[Infix to Postfix](/practice/code/infix-to-postfix/): convert an expression with brackets and precedence to postfix. Operands are single letters, the operators are `+ - * / ^`; `^` is the tightest and is right-associative, and the others are left-associative.

### By hand

What are `a+b*c`, `(a+b)*c`, `a-b-c` and `a^b^c` in postfix?

<details>
<summary>Answer</summary>

**`abc*+`**, **`ab+c*`**, **`ab-c-`** and **`abc^^`**. The letters keep their order. In `a+b*c` the `*` binds tighter, so it comes out first. In `a-b-c` the left `-` comes first; in `a^b^c` the right `^` does.

</details>

### Step 1: split at the loosest operator

The operator that is applied **last** is the one with the lowest precedence outside every bracket (the last one of its kind, except for `^`, where it is the first). It splits the expression in two: postfix of the left part, then of the right part, then the operator. `looks` counts the characters scanned.

````carousel

```python
PREC = {"+": 1, "-": 1, "*": 2, "/": 2, "^": 3}


def postfix_slow(s, looks):
    if len(s) == 1:
        return s
    depth, best = 0, -1
    for i, ch in enumerate(s):
        looks[0] += 1
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        elif depth == 0 and ch in PREC:
            if best < 0 or PREC[ch] < PREC[s[best]]:
                best = i
            elif PREC[ch] == PREC[s[best]] and ch != "^":
                best = i
    if best < 0:
        return postfix_slow(s[1:-1], looks)
    left = postfix_slow(s[:best], looks)
    return left + postfix_slow(s[best + 1:], looks) + s[best]


for s in ["a+b*c", "(a+b)*c", "a-b-c", "a^b^c"]:
    looks = [0]
    print(s, postfix_slow(s, looks), looks[0])
s = "a+" * 399 + "a"
looks = [0]
out = postfix_slow(s, looks)
print(len(s), out[:5] + "...", looks[0])
```

```text
a+b*c abc*+ 8
(a+b)*c ab+c* 15
a-b-c ab-c- 8
a^b^c abc^^ 8
799 aa+a+... 159999
```

<!-- slide -->

```javascript
const PREC = { "+": 1, "-": 1, "*": 2, "/": 2, "^": 3 };

function postfixSlow(s, looks) {
  if (s.length === 1) return s;
  let depth = 0, best = -1;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    looks[0]++;
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (depth === 0 && ch in PREC) {
      if (best < 0 || PREC[ch] < PREC[s[best]]) best = i;
      else if (PREC[ch] === PREC[s[best]] && ch !== "^") best = i;
    }
  }
  if (best < 0) return postfixSlow(s.slice(1, -1), looks);
  const left = postfixSlow(s.slice(0, best), looks);
  return left + postfixSlow(s.slice(best + 1), looks) + s[best];
}

for (const s of ["a+b*c", "(a+b)*c", "a-b-c", "a^b^c"]) {
  const looks = [0];
  console.log(s, postfixSlow(s, looks), looks[0]);
}
const s = "a+".repeat(399) + "a";
const looks = [0];
const out = postfixSlow(s, looks);
console.log(s.length, out.slice(0, 5) + "...", looks[0]);
```

```text
a+b*c abc*+ 8
(a+b)*c ab+c* 15
a-b-c ab-c- 8
a^b^c abc^^ 8
799 aa+a+... 159999
```

````

The examples are right, and the 799 characters of `a+a+a+...` take **159,999 looks**: every level scans the whole remaining string again, and the recursion is 400 levels deep.

### Step 2: a stack of operators

The letters keep their order, so a letter goes to the output **at once**. Only an operator has to wait: it must come out after its right operand, so it waits until something that binds less tightly, a closing bracket or the end shows that the operand is finished. A `(` is pushed. A `)` pops operators to the output up to the `(`. For an operator, **pop first** every operator on top that binds at least as tightly (higher precedence, or **equal precedence when the new operator is left-associative**), but never a `(`; then push it. At the end pop everything.

````carousel

```python
PREC = {"+": 1, "-": 1, "*": 2, "/": 2, "^": 3}


def postfix(s):
    out, ops = [], []
    for ch in s:
        if ch == "(":
            ops.append(ch)
        elif ch == ")":
            while ops[-1] != "(":
                out.append(ops.pop())
            ops.pop()
        elif ch in PREC:
            while ops and ops[-1] != "(":
                top = PREC[ops[-1]]
                if top > PREC[ch] or (top == PREC[ch] and ch != "^"):
                    out.append(ops.pop())
                else:
                    break
            ops.append(ch)
        else:
            out.append(ch)
    while ops:
        out.append(ops.pop())
    return "".join(out)


def postfix_slow(s):
    if len(s) == 1:
        return s
    depth, best = 0, -1
    for i, ch in enumerate(s):
        if ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        elif depth == 0 and ch in PREC:
            if best < 0 or PREC[ch] < PREC[s[best]]:
                best = i
            elif PREC[ch] == PREC[s[best]] and ch != "^":
                best = i
    if best < 0:
        return postfix_slow(s[1:-1])
    return postfix_slow(s[:best]) + postfix_slow(s[best + 1:]) + s[best]


x = 6


def rnd(n):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % n


def make(depth):
    if depth == 0 or rnd(3) == 0:
        return "abcde"[rnd(5)]
    s = make(depth - 1) + "+-*/^"[rnd(5)] + make(depth - 1)
    return "(" + s + ")" if rnd(2) else s


for s in ["a+b*c", "(a+b)*c", "a-b-c", "a^b^c", "a+b*(c^d-e)^(f+g*h)-i"]:
    print(s, postfix(s))
wrong = 0
for _ in range(300):
    s = make(4)
    wrong += postfix(s) != postfix_slow(s)
print(300, "expressions,", wrong, "wrong")
big = "(" * 5000 + "a" + ")" * 5000
print(len(big), postfix(big), len(big))
```

```text
a+b*c abc*+
(a+b)*c ab+c*
a-b-c ab-c-
a^b^c abc^^
a+b*(c^d-e)^(f+g*h)-i abcd^e-fgh*+^*+i-
300 expressions, 0 wrong
10001 a 10001
```

<!-- slide -->

```javascript
const PREC = { "+": 1, "-": 1, "*": 2, "/": 2, "^": 3 };

function postfix(s) {
  const out = [], ops = [];
  for (const ch of s) {
    if (ch === "(") {
      ops.push(ch);
    } else if (ch === ")") {
      while (ops[ops.length - 1] !== "(") out.push(ops.pop());
      ops.pop();
    } else if (ch in PREC) {
      while (ops.length && ops[ops.length - 1] !== "(") {
        const top = PREC[ops[ops.length - 1]];
        if (top > PREC[ch] || (top === PREC[ch] && ch !== "^")) {
          out.push(ops.pop());
        } else {
          break;
        }
      }
      ops.push(ch);
    } else {
      out.push(ch);
    }
  }
  while (ops.length) out.push(ops.pop());
  return out.join("");
}

function postfixSlow(s) {
  if (s.length === 1) return s;
  let depth = 0, best = -1;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (depth === 0 && ch in PREC) {
      if (best < 0 || PREC[ch] < PREC[s[best]]) best = i;
      else if (PREC[ch] === PREC[s[best]] && ch !== "^") best = i;
    }
  }
  if (best < 0) return postfixSlow(s.slice(1, -1));
  const left = postfixSlow(s.slice(0, best));
  return left + postfixSlow(s.slice(best + 1)) + s[best];
}

let x = 6;
function rnd(n) {
  x = (x * 7919 + 13) % 1000003;
  return x % n;
}

function make(depth) {
  if (depth === 0 || rnd(3) === 0) return "abcde"[rnd(5)];
  const s = make(depth - 1) + "+-*/^"[rnd(5)] + make(depth - 1);
  return rnd(2) ? "(" + s + ")" : s;
}

const examples = ["a+b*c", "(a+b)*c", "a-b-c", "a^b^c",
                  "a+b*(c^d-e)^(f+g*h)-i"];
for (const s of examples) {
  console.log(s, postfix(s));
}
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const s = make(4);
  wrong += postfix(s) !== postfixSlow(s) ? 1 : 0;
}
console.log(300, "expressions,", wrong, "wrong");
const big = "(".repeat(5000) + "a" + ")".repeat(5000);
console.log(big.length, postfix(big), big.length);
```

```text
a+b*c abc*+
(a+b)*c ab+c*
a-b-c ab-c-
a^b^c abc^^
a+b*(c^d-e)^(f+g*h)-i abcd^e-fgh*+^*+i-
300 expressions, 0 wrong
10001 a 10001
```

````

The five examples are as by hand, including the long one `a+b*(c^d-e)^(f+g*h)-i`. Checked against the slow split for 300 random expressions with brackets and all five operators: **0 wrong**. A string of 10,001 characters (5,000 brackets on each side of one letter) is read in **10,001 steps**.

## Next Greater and Nearest Smaller: the monotonic stack

[Next Greater](/practice/code/next-greater/): for each element, the first element to its right that is **strictly greater**, or -1. [Nearest Smaller Element](/practice/code/nearest-smaller-element/): for each element, the nearest element to its **left** that is strictly smaller, or -1.

### By hand

What is Next Greater of `4 5 2 10`, and Nearest Smaller of `4 5 2 10 8`?

<details>
<summary>Answer</summary>

Next Greater: **5, 10, 10, -1** (the puzzle). Nearest Smaller: **-1, 4, -1, 2, 2**. Nothing is left of the 4; the nearest smaller of the 5 is the 4; the 2 has nothing smaller before it; the 10 sees the 2; and the 8 sees the 2, because the 10 is not smaller.

</details>

### Step 1: look to the right for each element

For each element, walk to the right until a greater one turns up. `looks` counts the elements looked at.

````carousel

```python
def next_greater_slow(a):
    out, looks = [], 0
    for i in range(len(a)):
        j = i + 1
        while j < len(a):
            looks += 1
            if a[j] > a[i]:
                break
            j += 1
        out.append(a[j] if j < len(a) else -1)
    return out, looks


out, looks = next_greater_slow([4, 5, 2, 10])
print(*out, looks)
out, looks = next_greater_slow([3000 - k for k in range(3000)])
print(len(out), out[0], looks)
```

```text
5 10 10 -1 4
3000 -1 4498500
```

<!-- slide -->

```javascript
function nextGreaterSlow(a) {
  const out = [];
  let looks = 0;
  for (let i = 0; i < a.length; i++) {
    let j = i + 1;
    while (j < a.length) {
      looks++;
      if (a[j] > a[i]) break;
      j++;
    }
    out.push(j < a.length ? a[j] : -1);
  }
  return [out, looks];
}

let [out, looks] = nextGreaterSlow([4, 5, 2, 10]);
console.log(...out, looks);
const down = Array.from({ length: 3000 }, (_, k) => 3000 - k);
[out, looks] = nextGreaterSlow(down);
console.log(out.length, out[0], looks);
```

```text
5 10 10 -1 4
3000 -1 4498500
```

````

The example takes 4 looks. For a **descending** list of 3,000 values every element walks to the end and finds nothing: **4,498,500 looks**, `n² / 2`.

### Step 2: a stack of the values that are still waiting

Read from left to right and keep the **positions that are still waiting** for their answer on a stack. When a new value `v` arrives, it is the answer of **every waiting element that is smaller than `v`**, and those are on top, because the waiting values never go up from the bottom to the top (a waiting value that was smaller than the one above it would have been answered by it). So pop while the top is smaller than `v`, and give each popped position `v`; then `v` starts to wait. What is left at the end has no answer: -1.

<!-- play: monotone-stack -->
````carousel

```python
def next_greater(a):
    out = [-1] * len(a)
    stack = []
    steps = 0
    for i, v in enumerate(a):
        while stack and a[stack[-1]] < v:
            out[stack.pop()] = v
            steps += 1
        stack.append(i)
        steps += 1
    return out, steps


def next_greater_slow(a):
    out = []
    for i in range(len(a)):
        later = [v for v in a[i + 1:] if v > a[i]]
        out.append(later[0] if later else -1)
    return out


x = 8


def rnd(n):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % n


out, steps = next_greater([4, 5, 2, 10])
print(*out, steps)
wrong = 0
for _ in range(300):
    a = [rnd(10) for _ in range(rnd(15))]
    wrong += next_greater(a)[0] != next_greater_slow(a)
print(300, "arrays,", wrong, "wrong")
down = [3000 - k for k in range(3000)]
print("descending", next_greater(down)[1], "steps")
rand = [rnd(1000) for _ in range(3000)]
print("random", next_greater(rand)[1], "steps")
```

```text
5 10 10 -1 7
300 arrays, 0 wrong
descending 3000 steps
random 5994 steps
```

<!-- slide -->

```javascript
function nextGreater(a) {
  const out = new Array(a.length).fill(-1);
  const stack = [];
  let steps = 0;
  a.forEach((v, i) => {
    while (stack.length && a[stack[stack.length - 1]] < v) {
      out[stack.pop()] = v;
      steps++;
    }
    stack.push(i);
    steps++;
  });
  return [out, steps];
}

function nextGreaterSlow(a) {
  return a.map((v, i) => {
    const later = a.slice(i + 1).filter((w) => w > v);
    return later.length ? later[0] : -1;
  });
}

let x = 8;
function rnd(n) {
  x = (x * 7919 + 13) % 1000003;
  return x % n;
}

let [out, steps] = nextGreater([4, 5, 2, 10]);
console.log(...out, steps);
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const a = [];
  for (let n = rnd(15); n > 0; n--) a.push(rnd(10));
  wrong += nextGreater(a)[0].join() !== nextGreaterSlow(a).join() ? 1 : 0;
}
console.log(300, "arrays,", wrong, "wrong");
const down = Array.from({ length: 3000 }, (_, k) => 3000 - k);
console.log("descending", nextGreater(down)[1], "steps");
const rand = [];
for (let k = 0; k < 3000; k++) rand.push(rnd(1000));
console.log("random", nextGreater(rand)[1], "steps");
```

```text
5 10 10 -1 7
300 arrays, 0 wrong
descending 3000 steps
random 5994 steps
```

````

The example takes 7 steps (4 pushes and 3 pops). Checked against looking to the right for 300 random arrays: **0 wrong**. Each value is pushed once and popped at most once, so a descending list of 3,000 takes **3,000 steps** (nothing is ever popped), and 3,000 random values take **5,994**, against 4,498,500.

### Step 3: turn it round for the nearest smaller

Now the question looks **left** and asks for something **smaller**. Keep a stack of the **values** that could still be an answer. When `v` arrives, any value on the stack that is **greater than or equal to `v`** can never be the answer for `v` or for anything after it (`v` is nearer, and at least as small): pop them. What is left on top is the nearest smaller value, so the answer is read **before pushing** `v`, not when a value is popped.

````carousel

```python
def nearest_smaller(a):
    out, stack, steps = [], [], 0
    for v in a:
        while stack and stack[-1] >= v:
            stack.pop()
            steps += 1
        out.append(stack[-1] if stack else -1)
        stack.append(v)
        steps += 1
    return out, steps


def nearest_smaller_slow(a):
    out = []
    for i in range(len(a)):
        j = i - 1
        while j >= 0 and a[j] >= a[i]:
            j -= 1
        out.append(a[j] if j >= 0 else -1)
    return out


x = 12


def rnd(n):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % n


out, steps = nearest_smaller([4, 5, 2, 10, 8])
print(*out, steps)
wrong = 0
for _ in range(300):
    a = [rnd(10) for _ in range(rnd(15))]
    wrong += nearest_smaller(a)[0] != nearest_smaller_slow(a)
print(300, "arrays,", wrong, "wrong")
up = list(range(3000))
print("ascending", nearest_smaller(up)[1], "steps")
rand = [rnd(1000) for _ in range(3000)]
print("random", nearest_smaller(rand)[1], "steps")
```

```text
-1 4 -1 2 2 8
300 arrays, 0 wrong
ascending 3000 steps
random 5994 steps
```

<!-- slide -->

```javascript
function nearestSmaller(a) {
  const out = [], stack = [];
  let steps = 0;
  for (const v of a) {
    while (stack.length && stack[stack.length - 1] >= v) {
      stack.pop();
      steps++;
    }
    out.push(stack.length ? stack[stack.length - 1] : -1);
    stack.push(v);
    steps++;
  }
  return [out, steps];
}

function nearestSmallerSlow(a) {
  return a.map((v, i) => {
    let j = i - 1;
    while (j >= 0 && a[j] >= v) j--;
    return j >= 0 ? a[j] : -1;
  });
}

let x = 12;
function rnd(n) {
  x = (x * 7919 + 13) % 1000003;
  return x % n;
}

let [out, steps] = nearestSmaller([4, 5, 2, 10, 8]);
console.log(...out, steps);
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const a = [];
  for (let n = rnd(15); n > 0; n--) a.push(rnd(10));
  const fast = nearestSmaller(a)[0].join();
  wrong += fast !== nearestSmallerSlow(a).join() ? 1 : 0;
}
console.log(300, "arrays,", wrong, "wrong");
const up = Array.from({ length: 3000 }, (_, k) => k);
console.log("ascending", nearestSmaller(up)[1], "steps");
const rand = [];
for (let k = 0; k < 3000; k++) rand.push(rnd(1000));
console.log("random", nearestSmaller(rand)[1], "steps");
```

```text
-1 4 -1 2 2 8
300 arrays, 0 wrong
ascending 3000 steps
random 5994 steps
```

````

The example gives `-1 4 -1 2 2` in 8 steps. Checked against walking to the left for 300 random arrays: **0 wrong**. An ascending list of 3,000 values takes **3,000 steps**, and 3,000 random values **5,994**.

## Largest Rectangle in Histogram: the borders of a popped bar

[Largest Rectangle in Histogram](/practice/code/largest-rectangle-in-histogram/): the bars have width 1 and touch; find the area of the largest rectangle that fits inside them.

### By hand

What is the largest rectangle in the heights `2 1 5 6 2 3`?

<details>
<summary>Answer</summary>

**10**: the bars 5 and 6 together, with the height of the lower one, 5, and width 2. A rectangle always has the height of its **lowest bar**, so it is enough to ask, for every bar, how wide a rectangle it can be the lowest bar of.

</details>

### Step 1: stretch every bar

Take every bar as the lowest bar of the rectangle and stretch it left and right while the neighbours are at least as tall. The area is the height times the width reached.

````carousel

```python
def largest_slow(h):
    best = looks = 0
    for i in range(len(h)):
        left = right = i
        while left > 0 and h[left - 1] >= h[i]:
            left -= 1
            looks += 1
        while right + 1 < len(h) and h[right + 1] >= h[i]:
            right += 1
            looks += 1
        best = max(best, h[i] * (right - left + 1))
    return best, looks


print(*largest_slow([2, 1, 5, 6, 2, 3]))
print(*largest_slow([7] * 2000))
```

```text
10 9
14000 3998000
```

<!-- slide -->

```javascript
function largestSlow(h) {
  let best = 0, looks = 0;
  for (let i = 0; i < h.length; i++) {
    let left = i, right = i;
    while (left > 0 && h[left - 1] >= h[i]) {
      left--;
      looks++;
    }
    while (right + 1 < h.length && h[right + 1] >= h[i]) {
      right++;
      looks++;
    }
    best = Math.max(best, h[i] * (right - left + 1));
  }
  return [best, looks];
}

console.log(...largestSlow([2, 1, 5, 6, 2, 3]));
console.log(...largestSlow(Array(2000).fill(7)));
```

```text
10 9
14000 3998000
```

````

The example gives 10 after 9 looks. A histogram of 2,000 equal bars (height 7) gives 14,000, but every bar walks to both ends: **3,998,000 looks**.

### Step 2: the two borders from a stack

The widest rectangle that has a bar as its lowest bar runs from **the nearest lower bar on its left** to **the nearest lower bar on its right**: the two nearest smaller values of the last problem. One pass with a stack of bars whose heights go up finds both: when bar `i` is not higher than the top, `i` is the **right border** of the top (it is popped), and the bar below it on the stack is its **left border**. Two lists, `left` and `right`, are filled, and the best area `height * (right - left - 1)` is taken over all the bars.

````carousel

```python
def largest_two_arrays(h):
    n = len(h)
    left, right, stack = [-1] * n, [n] * n, []
    for i in range(n):
        while stack and h[stack[-1]] >= h[i]:
            right[stack.pop()] = i
        left[i] = stack[-1] if stack else -1
        stack.append(i)
    areas = [h[i] * (right[i] - left[i] - 1) for i in range(n)]
    return max(areas, default=0)


def largest_slow(h):
    best = 0
    for i in range(len(h)):
        left = right = i
        while left > 0 and h[left - 1] >= h[i]:
            left -= 1
        while right + 1 < len(h) and h[right + 1] >= h[i]:
            right += 1
        best = max(best, h[i] * (right - left + 1))
    return best


x = 5


def rnd(n):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % n


print(largest_two_arrays([2, 1, 5, 6, 2, 3]))
wrong = 0
for _ in range(300):
    h = [rnd(10) for _ in range(rnd(13))]
    wrong += largest_two_arrays(h) != largest_slow(h)
print(300, "histograms,", wrong, "wrong")
print(largest_two_arrays([7] * 2000))
```

```text
10
300 histograms, 0 wrong
14000
```

<!-- slide -->

```javascript
function largestTwoArrays(h) {
  const n = h.length;
  const left = Array(n).fill(-1), right = Array(n).fill(n), stack = [];
  for (let i = 0; i < n; i++) {
    while (stack.length && h[stack[stack.length - 1]] >= h[i]) {
      right[stack.pop()] = i;
    }
    left[i] = stack.length ? stack[stack.length - 1] : -1;
    stack.push(i);
  }
  let best = 0;
  for (let i = 0; i < n; i++) {
    best = Math.max(best, h[i] * (right[i] - left[i] - 1));
  }
  return best;
}

function largestSlow(h) {
  let best = 0;
  for (let i = 0; i < h.length; i++) {
    let left = i, right = i;
    while (left > 0 && h[left - 1] >= h[i]) left--;
    while (right + 1 < h.length && h[right + 1] >= h[i]) right++;
    best = Math.max(best, h[i] * (right - left + 1));
  }
  return best;
}

let x = 5;
function rnd(n) {
  x = (x * 7919 + 13) % 1000003;
  return x % n;
}

console.log(largestTwoArrays([2, 1, 5, 6, 2, 3]));
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const h = [];
  for (let n = rnd(13); n > 0; n--) h.push(rnd(10));
  wrong += largestTwoArrays(h) !== largestSlow(h) ? 1 : 0;
}
console.log(300, "histograms,", wrong, "wrong");
console.log(largestTwoArrays(Array(2000).fill(7)));
```

```text
10
300 histograms, 0 wrong
14000
```

````

The example gives 10, and the 300 random histograms give **0 wrong** against stretching the bars; the 2,000 equal bars give 14,000 again.

### Step 3: the area at the moment of the pop

The two lists are not needed: when a bar is **popped**, both borders are known at that moment. The right border is `i`, the bar that pops it, and the left border is the new top of the stack (or -1 if it is empty). Compute `height * (i - left - 1)` right there. To pop the bars that are still on the stack at the end, treat the position after the last bar as a bar of height 0. This is the finished version.

````carousel

```python
def largest(h):
    best = 0
    stack = []
    for i in range(len(h) + 1):
        now = h[i] if i < len(h) else 0
        while stack and h[stack[-1]] >= now:
            height = h[stack.pop()]
            left = stack[-1] if stack else -1
            best = max(best, height * (i - left - 1))
        stack.append(i)
    return best


def largest_slow(h):
    best = 0
    for i in range(len(h)):
        left = right = i
        while left > 0 and h[left - 1] >= h[i]:
            left -= 1
        while right + 1 < len(h) and h[right + 1] >= h[i]:
            right += 1
        best = max(best, h[i] * (right - left + 1))
    return best


x = 9


def rnd(n):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % n


print(largest([2, 1, 5, 6, 2, 3]), largest([]), largest([0, 0]))
wrong = 0
for _ in range(300):
    h = [rnd(10) for _ in range(rnd(13))]
    wrong += largest(h) != largest_slow(h)
print(300, "histograms,", wrong, "wrong")
rand = [rnd(1000) for _ in range(100000)]
print(len(rand), largest(rand))
up = [k + 1 for k in range(100000)]
formula = max((k + 1) * (100000 - k) for k in range(100000))
print(len(up), largest(up), formula)
```

```text
10 0 0
300 histograms, 0 wrong
100000 10890
100000 2500050000 2500050000
```

<!-- slide -->

```javascript
function largest(h) {
  let best = 0;
  const stack = [];
  for (let i = 0; i <= h.length; i++) {
    const now = i < h.length ? h[i] : 0;
    while (stack.length && h[stack[stack.length - 1]] >= now) {
      const height = h[stack.pop()];
      const left = stack.length ? stack[stack.length - 1] : -1;
      best = Math.max(best, height * (i - left - 1));
    }
    stack.push(i);
  }
  return best;
}

function largestSlow(h) {
  let best = 0;
  for (let i = 0; i < h.length; i++) {
    let left = i, right = i;
    while (left > 0 && h[left - 1] >= h[i]) left--;
    while (right + 1 < h.length && h[right + 1] >= h[i]) right++;
    best = Math.max(best, h[i] * (right - left + 1));
  }
  return best;
}

let x = 9;
function rnd(n) {
  x = (x * 7919 + 13) % 1000003;
  return x % n;
}

console.log(largest([2, 1, 5, 6, 2, 3]), largest([]), largest([0, 0]));
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const h = [];
  for (let n = rnd(13); n > 0; n--) h.push(rnd(10));
  wrong += largest(h) !== largestSlow(h) ? 1 : 0;
}
console.log(300, "histograms,", wrong, "wrong");
const rand = [];
for (let k = 0; k < 100000; k++) rand.push(rnd(1000));
console.log(rand.length, largest(rand));
const up = Array.from({ length: 100000 }, (_, k) => k + 1);
let formula = 0;
for (let k = 0; k < 100000; k++) {
  formula = Math.max(formula, (k + 1) * (100000 - k));
}
console.log(up.length, largest(up), formula);
```

```text
10 0 0
300 histograms, 0 wrong
100000 10890
100000 2500050000 2500050000
```

````

The examples give 10, 0 for no bars and 0 for two bars of height 0, and the 300 random histograms give **0 wrong**. 100,000 random bars (heights up to 999) have a largest rectangle of **10,890**; an ascending histogram `1, 2, ..., 100000` gives **2,500,050,000**, which is the formula `max((k + 1) * (n - k))`.

## MAX and MIN: count each element's subarrays

[MAX and MIN](/practice/code/max-and-min-of-all-subarrays/): the sum, over **all subarrays**, of the largest value minus the smallest value, modulo `1_000_000_007`.

### By hand

What is the sum for `1 2 3`, and for `3 1 2`?

<details>
<summary>Answer</summary>

`1 2 3`: the single elements give 0, `[1 2]` and `[2 3]` give 1 each, and `[1 2 3]` gives 2: **4**. `3 1 2`: `[3 1]` gives 2, `[1 2]` gives 1, `[3 1 2]` gives 2: **5**.

</details>

### Step 1: every subarray

For every start, move the end to the right, keeping the largest and the smallest value, and add the difference each time.

````carousel

```python
def max_min_slow(a):
    total = count = 0
    for i in range(len(a)):
        hi = lo = a[i]
        for j in range(i, len(a)):
            hi = max(hi, a[j])
            lo = min(lo, a[j])
            total += hi - lo
            count += 1
    return total, count


print(*max_min_slow([1, 2, 3]))
print(*max_min_slow([3, 1, 2]))
x = 3
a = []
for _ in range(2000):
    x = (x * 7919 + 13) % 1000003
    a.append(x % 1000)
print(*max_min_slow(a))
```

```text
4 6
5 6
1973662995 2001000
```

<!-- slide -->

```javascript
function maxMinSlow(a) {
  let total = 0, count = 0;
  for (let i = 0; i < a.length; i++) {
    let hi = a[i], lo = a[i];
    for (let j = i; j < a.length; j++) {
      hi = Math.max(hi, a[j]);
      lo = Math.min(lo, a[j]);
      total += hi - lo;
      count++;
    }
  }
  return [total, count];
}

console.log(...maxMinSlow([1, 2, 3]));
console.log(...maxMinSlow([3, 1, 2]));
let x = 3;
const a = [];
for (let k = 0; k < 2000; k++) {
  x = (x * 7919 + 13) % 1000003;
  a.push(x % 1000);
}
console.log(...maxMinSlow(a));
```

```text
4 6
5 6
1973662995 2001000
```

````

The examples give 4 and 5 over 6 subarrays each. For 2,000 values there are **2,001,000 subarrays**, and the work grows with the square of the length.

### Step 2: count the subarrays of each element

The sum of `(max - min)` is the sum of all the **maxima** minus the sum of all the **minima**, and the sum of the maxima can be counted **element by element**: `a[i]` is the largest in the subarrays that start after the nearest greater element on its left and end before the nearest greater element on its right, so there are `(i - left) * (right - i)` of them, and `a[i]` is added once for each. Both borders come from one pass of the monotonic stack. **Ties:** a subarray with several equal maxima must be counted once, so the left border is strict (a greater element) and the right border is not (a greater or equal element: pop with `<=`). The minima come for free: the minimum is minus the maximum of the negated values, so `max - min` is `sum_of_max(a) + sum_of_max(negated a)`.

````carousel

```python
def sum_of_max(a):
    n = len(a)
    left, right, stack = [-1] * n, [n] * n, []
    for i in range(n):
        while stack and a[stack[-1]] <= a[i]:
            right[stack.pop()] = i
        left[i] = stack[-1] if stack else -1
        stack.append(i)
    return sum(a[i] * (i - left[i]) * (right[i] - i) for i in range(n))


def max_min(a):
    return sum_of_max(a) + sum_of_max([-v for v in a])


def max_min_slow(a):
    total = 0
    for i in range(len(a)):
        for j in range(i, len(a)):
            total += max(a[i:j + 1]) - min(a[i:j + 1])
    return total


x = 3


def rnd(n):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % n


print(sum_of_max([1, 2, 3]), sum_of_max([-1, -2, -3]), max_min([1, 2, 3]))
print(max_min([3, 1, 2]), max_min([4, 4]), max_min([5]))
wrong = 0
for _ in range(300):
    a = [rnd(10) for _ in range(rnd(13))]
    wrong += max_min(a) != max_min_slow(a)
print(300, "arrays,", wrong, "wrong")
a = [rnd(1000) for _ in range(2000)]
print(max_min(a))
```

```text
14 -10 4
5 0 0
300 arrays, 0 wrong
1976249074
```

<!-- slide -->

```javascript
function sumOfMax(a) {
  const n = a.length;
  const left = Array(n).fill(-1), right = Array(n).fill(n), stack = [];
  for (let i = 0; i < n; i++) {
    while (stack.length && a[stack[stack.length - 1]] <= a[i]) {
      right[stack.pop()] = i;
    }
    left[i] = stack.length ? stack[stack.length - 1] : -1;
    stack.push(i);
  }
  let total = 0;
  for (let i = 0; i < n; i++) {
    total += a[i] * (i - left[i]) * (right[i] - i);
  }
  return total;
}

function maxMin(a) {
  return sumOfMax(a) + sumOfMax(a.map((v) => -v));
}

function maxMinSlow(a) {
  let total = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = i; j < a.length; j++) {
      const part = a.slice(i, j + 1);
      total += Math.max(...part) - Math.min(...part);
    }
  }
  return total;
}

let x = 3;
function rnd(n) {
  x = (x * 7919 + 13) % 1000003;
  return x % n;
}

console.log(sumOfMax([1, 2, 3]), sumOfMax([-1, -2, -3]), maxMin([1, 2, 3]));
console.log(maxMin([3, 1, 2]), maxMin([4, 4]), maxMin([5]));
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const a = [];
  for (let n = rnd(13); n > 0; n--) a.push(rnd(10));
  wrong += maxMin(a) !== maxMinSlow(a) ? 1 : 0;
}
console.log(300, "arrays,", wrong, "wrong");
const big = [];
for (let k = 0; k < 2000; k++) big.push(rnd(1000));
console.log(maxMin(big));
```

```text
14 -10 4
5 0 0
300 arrays, 0 wrong
1976249074
```

````

The first line shows the pieces for `1 2 3`: the sum of the maxima is **14**, the sum of the maxima of the negated list is **-10**, and the answer is **4**. Checked against looking at every subarray for 300 random arrays with many equal values: **0 wrong**. 2,000 values are done in two passes. The problem takes the answer modulo `1_000_000_007`.

## Maximum Rectangle: a histogram for every row

[Maximum Rectangle](/practice/code/maximum-rectangle/): the area of the largest rectangle of **1s** in a matrix of 0s and 1s.

### By hand

What is the largest rectangle of 1s in this matrix?

```text
1 0 1 0 0
1 0 1 1 1
1 1 1 1 1
1 0 0 1 0
```

<details>
<summary>Answer</summary>

**6**: the block of 2 rows and 3 columns in rows 1 and 2, columns 2 to 4. A rectangle has a **bottom row**; if you count, for each cell, the 1s straight above it (including itself), the numbers in a row are the heights of a histogram, and a rectangle of 1s whose bottom edge is on that row is a rectangle in that histogram. For the bottom row of the rectangle, row 2, the heights are `3 1 3 2 2`, and the largest rectangle in them has height 2 and width 3, in columns 2 to 4: 6.

</details>

### Step 1: try every rectangle

Try every top-left and bottom-right corner, and check with a table of sums that the rectangle holds only 1s. `tried` counts the rectangles.

````carousel

```python
def best_slow(m):
    rows, cols = len(m), len(m[0])
    pre = [[0] * (cols + 1) for _ in range(rows + 1)]
    for i in range(rows):
        for j in range(cols):
            pre[i + 1][j + 1] = (m[i][j] + pre[i][j + 1] + pre[i + 1][j]
                                 - pre[i][j])
    best = tried = 0
    for t in range(rows):
        for l in range(cols):
            for b in range(t, rows):
                for r in range(l, cols):
                    tried += 1
                    area = (b - t + 1) * (r - l + 1)
                    ones = (pre[b + 1][r + 1] - pre[t][r + 1]
                            - pre[b + 1][l] + pre[t][l])
                    if ones == area and area > best:
                        best = area
    return best, tried


m = [[1, 0, 1, 0, 0], [1, 0, 1, 1, 1], [1, 1, 1, 1, 1], [1, 0, 0, 1, 0]]
print(*best_slow(m))
x = 7
big = []
for _ in range(40):
    row = []
    for _ in range(40):
        x = (x * 7919 + 13) % 1000003
        row.append(0 if x % 5 == 0 else 1)
    big.append(row)
print(*best_slow(big))
```

```text
6 150
35 672400
```

<!-- slide -->

```javascript
function bestSlow(m) {
  const rows = m.length, cols = m[0].length;
  const pre = [];
  for (let i = 0; i <= rows; i++) pre.push(Array(cols + 1).fill(0));
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      pre[i + 1][j + 1] = m[i][j] + pre[i][j + 1] + pre[i + 1][j]
                          - pre[i][j];
    }
  }
  let best = 0, tried = 0;
  for (let t = 0; t < rows; t++) {
    for (let l = 0; l < cols; l++) {
      for (let b = t; b < rows; b++) {
        for (let r = l; r < cols; r++) {
          tried++;
          const area = (b - t + 1) * (r - l + 1);
          const ones = pre[b + 1][r + 1] - pre[t][r + 1]
                       - pre[b + 1][l] + pre[t][l];
          if (ones === area && area > best) best = area;
        }
      }
    }
  }
  return [best, tried];
}

const m = [[1, 0, 1, 0, 0], [1, 0, 1, 1, 1],
           [1, 1, 1, 1, 1], [1, 0, 0, 1, 0]];
console.log(...bestSlow(m));
let x = 7;
const big = [];
for (let i = 0; i < 40; i++) {
  const row = [];
  for (let j = 0; j < 40; j++) {
    x = (x * 7919 + 13) % 1000003;
    row.push(x % 5 === 0 ? 0 : 1);
  }
  big.push(row);
}
console.log(...bestSlow(big));
```

```text
6 150
35 672400
```

````

The example gives 6 after **150** rectangles. A 40 by 40 matrix of mostly 1s gives 35 after **672,400**.

### Step 2: the histogram of each row

Keep one list of heights. For each row: a 1 adds one to its height and a 0 sets it to 0. Then run the largest rectangle of the last problem on the heights, and keep the best. One visit to every cell and two visits to each stack entry: O(rows × columns).

````carousel

```python
def largest(h):
    best = 0
    stack = []
    for i in range(len(h) + 1):
        now = h[i] if i < len(h) else 0
        while stack and h[stack[-1]] >= now:
            height = h[stack.pop()]
            left = stack[-1] if stack else -1
            best = max(best, height * (i - left - 1))
        stack.append(i)
    return best


def maximal_rectangle(m):
    heights = [0] * len(m[0])
    best = 0
    for row in m:
        for j, v in enumerate(row):
            heights[j] = heights[j] + 1 if v == 1 else 0
        best = max(best, largest(heights))
    return best


def best_slow(m):
    best = 0
    for t in range(len(m)):
        for b in range(t, len(m)):
            for l in range(len(m[0])):
                for r in range(l, len(m[0])):
                    cells = [m[i][j] for i in range(t, b + 1)
                             for j in range(l, r + 1)]
                    if all(cells):
                        best = max(best, len(cells))
    return best


x = 7


def rnd(n):
    global x
    x = (x * 7919 + 13) % 1000003
    return x % n


m = [[1, 0, 1, 0, 0], [1, 0, 1, 1, 1], [1, 1, 1, 1, 1], [1, 0, 0, 1, 0]]
print(maximal_rectangle(m))
wrong = 0
for _ in range(300):
    rows, cols = rnd(5) + 1, rnd(6) + 1
    g = [[rnd(2) for _ in range(cols)] for _ in range(rows)]
    wrong += maximal_rectangle(g) != best_slow(g)
print(300, "matrices,", wrong, "wrong")
big = [[0 if rnd(5) == 0 else 1 for _ in range(400)] for _ in range(400)]
print(len(big) * len(big[0]), "cells,", maximal_rectangle(big))
ones = [[1] * 500 for _ in range(500)]
print(len(ones) * len(ones[0]), "cells,", maximal_rectangle(ones))
```

```text
6
300 matrices, 0 wrong
160000 cells, 57
250000 cells, 250000
```

<!-- slide -->

```javascript
function largest(h) {
  let best = 0;
  const stack = [];
  for (let i = 0; i <= h.length; i++) {
    const now = i < h.length ? h[i] : 0;
    while (stack.length && h[stack[stack.length - 1]] >= now) {
      const height = h[stack.pop()];
      const left = stack.length ? stack[stack.length - 1] : -1;
      best = Math.max(best, height * (i - left - 1));
    }
    stack.push(i);
  }
  return best;
}

function maximalRectangle(m) {
  const heights = Array(m[0].length).fill(0);
  let best = 0;
  for (const row of m) {
    row.forEach((v, j) => {
      heights[j] = v === 1 ? heights[j] + 1 : 0;
    });
    best = Math.max(best, largest(heights));
  }
  return best;
}

function bestSlow(m) {
  let best = 0;
  for (let t = 0; t < m.length; t++) {
    for (let b = t; b < m.length; b++) {
      for (let l = 0; l < m[0].length; l++) {
        for (let r = l; r < m[0].length; r++) {
          let all = true;
          for (let i = t; i <= b; i++) {
            for (let j = l; j <= r; j++) if (!m[i][j]) all = false;
          }
          if (all) best = Math.max(best, (b - t + 1) * (r - l + 1));
        }
      }
    }
  }
  return best;
}

let x = 7;
function rnd(n) {
  x = (x * 7919 + 13) % 1000003;
  return x % n;
}

const m = [[1, 0, 1, 0, 0], [1, 0, 1, 1, 1],
           [1, 1, 1, 1, 1], [1, 0, 0, 1, 0]];
console.log(maximalRectangle(m));
let wrong = 0;
for (let k = 0; k < 300; k++) {
  const rows = rnd(5) + 1, cols = rnd(6) + 1;
  const g = [];
  for (let i = 0; i < rows; i++) {
    const row = [];
    for (let j = 0; j < cols; j++) row.push(rnd(2));
    g.push(row);
  }
  wrong += maximalRectangle(g) !== bestSlow(g) ? 1 : 0;
}
console.log(300, "matrices,", wrong, "wrong");
const big = [];
for (let i = 0; i < 400; i++) {
  const row = [];
  for (let j = 0; j < 400; j++) row.push(rnd(5) === 0 ? 0 : 1);
  big.push(row);
}
console.log(big.length * big[0].length, "cells,", maximalRectangle(big));
const ones = Array.from({ length: 500 }, () => Array(500).fill(1));
console.log(ones.length * ones[0].length, "cells,", maximalRectangle(ones));
```

```text
6
300 matrices, 0 wrong
160000 cells, 57
250000 cells, 250000
```

````

The example gives 6. The 300 random small matrices give **0 wrong** against trying every rectangle. A 400 by 400 matrix (160,000 cells) is done in one pass and gives 57, and a 500 by 500 matrix of 1s gives 250,000.

## What you already know

- **Double Character Trouble:** taught in the last lecture: a stack of the characters that are not deleted. [Solve it](/practice/code/double-character-trouble/).
- **Daily Temperatures:** the Next Greater problem with the **distance** to the next greater value instead of the value: push the position, and give a popped position `i - popped`. [Solve it](/practice/code/daily-temperatures/).

## The day's problems

- **Evaluate Expression:** a stack of numbers; new today. [Solve it](/practice/code/evaluate-expression/).
- **Infix to Postfix:** a stack of operators that wait; new today. [Solve it](/practice/code/infix-to-postfix/).
- **Next Greater** and **Nearest Smaller Element:** the monotonic stack, turned round; new today. [Next Greater](/practice/code/next-greater/), [Nearest Smaller Element](/practice/code/nearest-smaller-element/).
- **Largest Rectangle in Histogram:** the area at the moment of the pop; new today. [Solve it](/practice/code/largest-rectangle-in-histogram/).
- **MAX and MIN:** count the subarrays of each element; new today. [Solve it](/practice/code/max-and-min-of-all-subarrays/).
- **Maximum Rectangle:** a histogram for every row; new today. [Solve it](/practice/code/maximum-rectangle/).
- **Double Character Trouble:** from the last lecture, above.

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| an expression with operators after their operands | a stack of numbers; an operator pops two | O(n), one pass |
| brackets and precedence in an expression | a stack of operators that wait; pop the tighter ones first | O(n), one pass |
| the next greater or smaller value to the right or left | a monotonic stack of the values still waiting | O(n), each item pushed and popped once |
| the first lower bar on each side | the same stack; the bar that pops and the bar below | O(n) |
| the largest rectangle in a histogram | the stack, with the area computed at the pop | O(n) |
| the largest rectangle of 1s in a matrix | a histogram for every row | O(rows × columns) |
| something summed over all subarrays | count the subarrays of each element from its two borders | O(n) |
| the minimum from a function for the maximum | the same function on the negated values | one more pass |

## A recipe

1. **Say what is waiting**: an operator, a value without an answer, a bar without a lower neighbour.
2. **Decide the order** of the stack (the values only go down, or only go up, from the bottom to the top) and what a new item pops.
3. **Decide when the answer is read**: at the pop (the next greater, a bar's area) or before the push (the nearest smaller).
4. **Be strict on one side only** when equal values must not be counted twice.
5. **Add a sentinel** (a last bar of height 0) so that what is left on the stack is also measured.
6. **Read the answer for what is left** (-1, or the end of the array) when the stack is not empty.
7. **Check against the slow way** on many small random inputs, with equal values and zeros.

## Tricks and traps

| Situation | Do this | Not this |
|---|---|---|
| An operator in postfix | `b = pop()`, then `a = pop()`; apply `a op b` | the operands the other way round |
| Division | truncate toward zero (absolute values, then the sign) | `//` on a negative number |
| An operator of equal precedence | pop it if the new one is left-associative | pop it for `^` |
| A `(` on the stack | never pop it for an operator | popping to the output |
| Next Greater with equal values | pop only while the top is **strictly** smaller | `<=`: equal values answer each other |
| The stack holds | positions, so the answer can be placed | values only |
| The nearest smaller | pop while the top is `>=`, then read the top | reading after the push |
| The last bar of a histogram | a sentinel of height 0 | leaving bars on the stack unmeasured |
| The width of a popped bar | `i - left - 1` | `i - left` |
| Equal maxima in MAX and MIN | strict on one side, not on the other | counting a subarray twice |
| Large sums | the modulo at the end | missing it |

## Cheat sheet

| When you see | Think |
|---|---|
| "postfix", "RPN", "evaluate" | a stack of numbers; an operator pops two |
| "infix to postfix", "precedence" | operators wait; pop the ones that bind at least as tightly |
| "next greater", "first larger to the right" | a stack of waiting positions; pop what the new value beats |
| "nearest smaller on the left" | pop while `>=`; the top is the answer |
| "largest rectangle", "histogram" | stack of bars; area at the pop; sentinel 0 |
| "rectangle of 1s in a matrix" | histogram of each row |
| "sum over all subarrays of max / min" | `(i - left) * (right - i)` for each element; negate for the minimum |

```mermaid
flowchart TD
  Q["Something has to wait<br>for a later item"] --> W{"What does the later<br>item settle?"}
  W -->|"the operators before it"| E["Stack of operators:<br>pop the tighter ones"]
  W -->|"the two last results"| V["Stack of numbers:<br>an operator pops two"]
  W -->|"the smaller or greater<br>values before it"| M["Monotonic stack:<br>pop what it beats"]
  M --> R{"What is asked?"}
  R -->|"its value or position"| A["Answer at the pop"]
  R -->|"how far it reaches"| B["Borders: the bar that pops<br>and the bar below"]
  B --> C["Area, or count of subarrays,<br>at the pop"]
  E --> D["Check the empty stack<br>and what is left at the end"]
  V --> D
  A --> D
  C --> D
```

## Real-world examples

- **Calculators and compilers.** A calculator with postfix entry, and the evaluator inside a compiler or a spreadsheet, push numbers and apply an operator to the top two. A compiler turns an infix expression with brackets into postfix (or a tree) with the stack of operators of this lecture.
- **The stock span and "days until warmer".** The number of days until a price or a temperature is higher is the Next Greater problem, run over the days with a stack.
- **Skylines and layouts.** The largest rectangle that fits under a skyline, the largest free block in a grid of a floor plan or a screen, is the histogram problem applied row by row.
- **Time series.** "For every point, how far back is the last lower value?" is the Nearest Smaller problem, used for support levels in a chart and for the span of a record low.
- **Analytics over all windows.** The sum of the maximum or the minimum over every window of a stream counts the windows in which each value is the extreme, as MAX and MIN does.

## Practice

### 1. Evaluate by hand

What is `5 1 2 + 4 * + 3 -`?

<details>
<summary>Answer</summary>

`1 2 +` is 3; `3 4 *` is 12; `5 12 +` is 17; `17 3 -` is **14**. The stack went 5; 5 1; 5 1 2; 5 3; 5 3 4; 5 12; 17; 17 3; 14.

</details>

### 2. Division

What are `-7 3 /`, `7 -3 /` and `-7 -3 /` with truncation toward zero, and what does Python's `//` give for the first?

<details>
<summary>Answer</summary>

**-2**, **-2** and **2**. Python's `-7 // 3` is **-3**, because `//` floors: that is the trap.

</details>

### 3. To postfix by hand

What is `a*(b+c)-d/e` in postfix?

<details>
<summary>Answer</summary>

**`abc+*de/-`**. The brackets make `b+c` come first, then the `*`; the `/` binds tighter than the `-`, so `de/` is a unit; the `-` comes last.

</details>

### 4. The stack of operators

For `a+b*c-d`, what does the stack of operators hold after reading `c`, and what comes out when `-` arrives?

<details>
<summary>Answer</summary>

After `c` the stack holds `+` and `*` (the `*` on top). When `-` arrives it has lower precedence than `*` and the same as `+` (left-associative), so it pops **`*`** and then **`+`** to the output, and is pushed itself. The output so far is `abc*+`, and the final answer is `abc*+d-`.

</details>

### 5. The waiting stack

Run Next Greater on `2 7 4 3 5 1 6` by hand. What does the stack hold after reading the 5, and what is the answer?

<details>
<summary>Answer</summary>

After the 5 the stack holds the 7 and the 5: the 4 and the 3 were popped by the 5 and have the answer 5. The answer is **7, -1, 5, 5, 6, 6, -1**: the 1 is answered by the 6, the 5 by the 6, and the 7 and the 6 are left, with -1.

</details>

### 6. Why `i - left - 1`

In the finished histogram, a popped bar has `i = 5` and the new top of the stack is at position 1. What is the width, and which bars does it cover?

<details>
<summary>Answer</summary>

`5 - 1 - 1 =` **3**: the bars at positions **2, 3 and 4**. The bar at position 1 (the left border) and the bar at 5 (the right border) are both lower, so they are not in the rectangle.

</details>

### 7. A rectangle by hand

What is the largest rectangle of 1s in `1 1 0 / 1 1 1 / 0 1 1`, and what are the heights of row 1 (the second row)?

<details>
<summary>Answer</summary>

**4**. The heights of the second row are `2 2 1`, and the best rectangle in them is `2 2` with height 2 and width 2.

</details>

### 8. Find the bug

A solution of MAX and MIN stops at an element that is greater **or equal** on **both** sides of an element. What goes wrong, and on which input?

<details>
<summary>Answer</summary>

A subarray whose largest value occurs twice is counted for **neither** element: each stops at the other. On `[3, 1, 3]` the sum of the maxima should be 16, and the solution finds 13, because the whole subarray `[3, 1, 3]` (maximum 3) is never counted. One side must be strict and the other not, so that such a subarray is counted once.

</details>

## Project: a stack lab

1. Write Evaluate Expression with a stack, and extend it with the operators `^` and unary minus, with a table of operators.
2. Write Infix to Postfix, then **chain** it with Evaluate Expression into a calculator that takes `3+4*2`, and test it against Python's `eval` on random expressions.
3. Write Next Greater, and make it work on a **circular** list (the next greater element after the end wraps to the front) by going round twice.
4. Write Daily Temperatures (the distance to the next greater) with the same stack.
5. Write the Largest Rectangle with the two lists and with the area at the pop, and count the stack operations on 1, 10, 100 and 1,000 bars.
6. Write Maximum Rectangle, then **Maximal Square** (the largest square of 1s) by the same row-by-row idea with a different update.
7. A challenge: write MAX and MIN for **windows of size k** only (the sum of `max - min` over all windows of length k) with two monotonic queues, and say how it differs from the stack.
8. A challenge: write the sum of the **minimum** of all subarrays (Sum of Subarray Minimums) with the same borders, and say which side is strict.

## Interview questions

> [!interview] "Evaluate a Reverse Polish Notation expression."
> Push every number. For an operator, pop the right operand, then the left operand, apply it and push the result. The answer is the one number left. Truncate division toward zero, and do not search the list for operators. O(n).

> [!interview] "Convert infix to postfix."
> Letters go to the output. A `(` is pushed, a `)` pops to the output up to the `(`. For an operator, pop every operator on top (not a `(`) that has higher precedence, or equal precedence if the new one is left-associative; then push it. At the end pop everything. O(n).

> [!interview] "Find the next greater element for each element."
> A stack of positions that are still waiting. For each value, pop while the top is strictly smaller and give each popped position this value; then push this position. What is left on the stack gets -1. Each position is pushed once and popped at most once: O(n).

> [!interview] "Find the largest rectangle in a histogram."
> A stack of bars with going-up heights. When a bar is not higher than the top, pop the top: its right border is the current bar and its left border is the new top, so its area is `height * (i - left - 1)`. Add a last bar of height 0 to pop what is left. O(n).

> [!interview] "Find the largest rectangle of 1s in a binary matrix."
> Keep a list of heights, one per column: add 1 for a 1 and reset to 0 for a 0. After each row run the histogram algorithm on the heights and keep the best. O(rows × columns).

## Quiz

1. In postfix, which operand is popped first for `a - b`?
   - A) `a`, the left operand
   - B) `b`, the right operand
   - C) The operator
   - D) It does not matter
2. What is `-7 / 2` when the division truncates toward zero?
   - A) -4
   - B) -3
   - C) -3.5
   - D) 3
3. In Infix to Postfix, what happens to a letter?
   - A) It waits on the stack
   - B) It goes to the output at once
   - C) It is popped by an operator
   - D) It is discarded
4. For `a^b^c`, why does the new `^` not pop the `^` on the stack?
   - A) `^` is right-associative, so equal precedence does not pop
   - B) `^` has the lowest precedence
   - C) Brackets are missing
   - D) It always pops
5. In Next Greater, when a new value arrives, what does it do to the waiting elements that are smaller than it?
   - A) It is their answer: they are popped and given this value
   - B) It deletes them
   - C) It waits behind them
   - D) Nothing
6. For a descending list of 3,000 values, how many steps does the stack take for Next Greater in the lecture, and how many looks does looking right take?
   - A) 3,000 steps against 4,498,500 looks
   - B) 4,498,500 steps against 3,000 looks
   - C) 6,000 steps against 6,000 looks
   - D) 3,000 either way
7. In the Largest Rectangle, what are the two borders of a popped bar?
   - A) The first and the last bar
   - B) The bar that pops it (right) and the bar below it on the stack (left)
   - C) The two tallest bars
   - D) The bars next to it
8. Why is a last bar of height 0 added to the histogram?
   - A) To make the area larger
   - B) To pop the bars still on the stack, so they are measured too
   - C) To count the bars
   - D) It is not needed

<details>
<summary>Show Answer Key</summary>

1. **B**: the right operand is on top of the stack.
2. **B**: toward zero, not toward minus infinity.
3. **B**: only the operators wait.
4. **A**: right-associative operators do not pop on equal precedence.
5. **A**: the new value is their next greater.
6. **A**: nothing is ever popped, so 3,000 pushes, against `n² / 2` looks.
7. **B**: the first lower bar on each side.
8. **B**: the bars still on the stack would otherwise never be measured.

</details>

For more practice, take the full quiz set [Stacks 2: postfix, the monotonic stack, histograms and counting subarrays](/practice/quiz/stacks-2-postfix-the-monotonic-stack-histograms-and-counting-subarrays/) (16 questions).

## Glossary

- **Postfix (Reverse Polish Notation):** writing each operator after its operands, so no brackets are needed.
- **Infix:** writing each operator between its operands, which needs brackets and precedence.
- **Precedence:** which operator binds more tightly, such as `*` over `+`.
- **Associativity:** which way equal operators group: left for `a-b-c`, right for `a^b^c`.
- **Monotonic stack:** a stack whose values only go one way from the bottom to the top.
- **Waiting:** an item that has not yet met the item that answers it.
- **Histogram:** bars of width 1 side by side, each with a height.
- **Border:** the first lower bar (or greater element) on one side of an element.
- **Sentinel:** an extra item at the end (a bar of height 0) that makes the last step work like all the others.

## Practice problems for this lecture

The problem map sets 8 coding problems for this lecture's day. Seven are new, and one was taught in the last lecture:

| Problem | Level | |
|---|---|---|
| Evaluate Expression: the operands are the last two results | Beginner | [Solve it now](/practice/code/evaluate-expression/) |
| Infix to Postfix: the operators wait | Intermediate | [Solve it now](/practice/code/infix-to-postfix/) |
| Next Greater: the monotonic stack | Beginner | [Solve it now](/practice/code/next-greater/) |
| Nearest Smaller Element: turned round | Intermediate | [Solve it now](/practice/code/nearest-smaller-element/) |
| Largest Rectangle in Histogram: the borders of a popped bar | Advanced | [Solve it now](/practice/code/largest-rectangle-in-histogram/) |
| MAX and MIN: count each element's subarrays | Advanced | [Solve it now](/practice/code/max-and-min-of-all-subarrays/) |
| Maximum Rectangle: a histogram for every row | Intermediate | [Solve it now](/practice/code/maximum-rectangle/) |
| Double Character Trouble (last lecture) | Intermediate | [Solve it now](/practice/code/double-character-trouble/) |

The tests check the answers, not the method; the big tests are too big for the slow way. Write the slow way first and check the fast one against it on small inputs. For a practice quiz, take [Stacks 2: postfix, the monotonic stack, histograms and counting subarrays](/practice/quiz/stacks-2-postfix-the-monotonic-stack-histograms-and-counting-subarrays/) (16 questions).

## Go deeper on the site

- [Stacks 1](../12-stacks-1/README.md): push, pop, and comparing with the top
- [Linked List 3](../11-linked-list-3/README.md): another structure kept in order by use
- [Hashing 1](../05-hashing-1/README.md): the dictionary that a design problem keeps beside a stack
- The [problem map](/practice/problem-map/#lecture-57): this lecture's place in the program

## Further reading & sources

- [Reverse Polish notation](https://en.wikipedia.org/wiki/Reverse_Polish_notation) (Wikipedia) - postfix notation, and evaluating it with a stack.
- [Shunting yard algorithm](https://en.wikipedia.org/wiki/Shunting_yard_algorithm) (Wikipedia) - converting infix to postfix with a stack of operators.
- [All nearest smaller values](https://en.wikipedia.org/wiki/All_nearest_smaller_values) (Wikipedia) - the nearest smaller value problem, and how a stack solves it.
- [Operator associativity](https://en.wikipedia.org/wiki/Operator_associativity) (Wikipedia) - left and right association, and why `a^b^c` groups to the right.

## Next
