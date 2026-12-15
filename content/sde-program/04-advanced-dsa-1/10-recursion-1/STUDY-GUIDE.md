# Recursion 1
*halving the exponent, the digits of a number, a chain that ends, rules that call themselves several times, Fibonacci by doubling, and printing before or after the call*

> [!oneline] A recursion is a rule written in terms of itself plus a base case that stops it, and its cost is the number of calls, so each problem here starts from the rule as it stands, counts the calls, and removes the waste. A power x^n is the square of x^(n div 2), times one more x when n is odd, so asking for the half once costs about log2 n calls: 61 for n = 10^18, where multiplying n times would take thirty years. The sum of the digits is the last digit plus the sum of the digits of the rest, with the base case 0, and because 10 leaves the remainder 1 modulo 9, every digit sum keeps the remainder: a number is magic exactly when n mod 9 is 1. A rule that calls itself three times costs about 1.84^n calls; keeping the answers makes it about 3n calls, and sliding three variables along makes it n steps with no stack. A Fibonacci number for n up to 10^18 is found by returning the pair (F(n), F(n + 1)) and halving n with F(2k) = a(2b − a) and F(2k + 1) = a² + b². A print after the recursive call prints in reverse and a print before it prints in order. Every section below goes in the same order: the slow way and its cost, the one observation that removes the waste, and the finished program last.

## Implement Power Function: halving the exponent

The task: (x^n) mod d, for n up to 10^18, with a recursion that halves the exponent.

The slow way multiplies by x, n times, taking the remainder at every step. For n = 10^18 that is 10^18 multiplications, about 30 years at a billion a second:

```pseudo
function power_loop(x, n, d)                    // n multiplications
    result = 1 mod d
    repeat n times
        result = result * x mod d
    return result
```

x^n is the square of x^(n div 2), with one more x when n is odd. So the recursion asks for the half once, keeps it, squares it and multiplies by x if n is odd. The base case n = 0 gives 1 mod d, which is 0 when d is 1:

```pseudo
function power(x, n, d)                         // about log2(n) calls
    if n == 0
        return 1 mod d
    half = power(x, n div 2, d)
    result = half * half mod d
    if n is odd
        result = result * x mod d
    return result                               // 0 .. d - 1, also for negative x
```

> [!worked] 3 to the power 13
> The exponents go 13, 6, 3, 1, 0 and the answers come back 1, 3, 27, 729 and 1,594,323. For n = 10^18 there are 61 calls, one for each bit of n and the base case.

> [!mistakes]
> - Asking for the half twice: the calls double at each level, and there are n of them.
> - A base case that returns 1, for d = 1 the answer is 0.
> - Using a negative remainder in a language where mod can be negative.

## Sum of Digits: a number that shrinks

The task: the sum of the decimal digits of n, as a recursion.

The slow way is a loop that takes the last digit, n mod 10, adds it and cuts it off, n div 10, one step for each digit:

```pseudo
function digit_sum_loop(n)                      // one step per digit
    total = 0
    while n != 0
        total = total + n mod 10
        n = n div 10
    return total
```

The same rule is a recursion: the sum of the digits of n is its last digit plus the sum of the digits of what is left. The number 0 has no digits, which is the base case. Each call waits for the next to answer:

```pseudo
function digit_sum(n)                           // one call per digit, plus one
    if n == 0
        return 0
    return n mod 10 + digit_sum(n div 10)
```

> [!worked] The number 1729
> The calls are 1729, 172, 17, 1 and 0, and the answers come back 0, 1, 8, 10 and 19. For 10^18 there are 20 calls, a stack 20 deep.

> [!mistakes]
> - A base case for one digit that skips 0.
> - Using n div 10 on a negative number in a language that rounds toward zero.
> - Forgetting that the answer of the call must be used (returned).

## Is magic?: a chain that ends

The task: do repeated sums of the digits of n end in 1?

The slow way is the chain as a recursion: a number of one digit is magic exactly when it is 1, and any other number is magic when its digit sum is. The longest chain below 20,000 takes 3 rounds, because a digit sum is tiny next to the number:

```pseudo
function is_magic_chain(n)                      // a few rounds
    if n < 10
        return n == 1
    return is_magic_chain(digit_sum(n))
```

10 leaves the remainder 1 modulo 9, and so does every power of 10, so a digit d at the place 10^k is d more than a multiple of 9. A number has the same remainder modulo 9 as the sum of its digits, and every round of adding keeps it. The single digit at the end therefore has the remainder n mod 9: it is 1 exactly when n mod 9 is 1 (and 9 when n mod 9 is 0):

```pseudo
function is_magic(n)                            // O(1), for n above 0
    return n mod 9 == 1
```

> [!worked] The numbers 83557 and 99
> 83557 → 28 → 10 → 1, and all of 83557, 28, 10 and 1 leave the remainder 1 modulo 9: magic. 99 leaves 0, and the chain 99 → 18 → 9 ends in 9: not magic.

> [!mistakes]
> - Testing n mod 9 == 0 or the digit sum: a multiple of 9 ends in 9, not 0.
> - Using the formula for n = 0.
> - Simulating the chain for a number of a million digits when n mod 9 is enough.

## Another sequence problem: a rule that calls itself three times

The task: f(0) = 0, f(1) = 1, f(2) = 1, and f(n) = f(n − 1) + f(n − 2) + f(n − 3) + n; find f(n) modulo 10^9 + 7 for n up to 10^6.

The slow way is the rule as it stands. Each call makes three more, and the calls grow by about 1.84 for each n: f(10) makes 289, f(20) makes 128,287 and f(25) makes 2,700,421 calls:

```pseudo
function f(n)                                   // about 1.84^n calls
    if n == 0: return 0
    if n < 3: return 1
    return (f(n - 1) + f(n - 2) + f(n - 3) + n) mod 1000000007
```

The calls ask for the same terms again and again. Keep a table: look a term up before working it out, and store it after. Each term is now worked out once, about 3n calls in all, but the stack is still n deep:

```pseudo
function f_memo(n, table)                       // about 3n calls, a stack n deep
    if n in table: return table[n]
    if n == 0: result = 0
    else if n < 3: result = 1
    else result = (f_memo(n - 1) + f_memo(n - 2) + f_memo(n - 3) + n) mod 1000000007
    table[n] = result
    return result
```

A term needs only the three before it. Keep three numbers and slide them along: n steps, no table and no stack:

```pseudo
function nth_term(n)                            // n steps, O(1) memory
    if n < 3: return [0, 1, 1][n]
    a = 0
    b = 1
    c = 1                                       // f(k - 3), f(k - 2), f(k - 1)
    for k from 3 to n
        (a, b, c) = (b, c, (a + b + c + k) mod 1000000007)
    return c
```

> [!worked] The first terms
> f(3) = 1 + 1 + 0 + 3 = 5, f(4) = 5 + 1 + 1 + 4 = 11, f(5) = 11 + 5 + 1 + 5 = 22, f(6) = 44. f(25) takes 70 calls with the table instead of 2,700,421.

> [!mistakes]
> - Recursing for n = 10^6: the stack overflows.
> - Forgetting the remainder at each step.
> - Adding n instead of k in the loop.

## Find Fibonacci - II: n up to 10^18

The task: F(0) = 0, F(1) = 1, F(n) = F(n − 1) + F(n − 2); find F(n) modulo 10^9 + 7 for n up to 10^18.

The slow way is the rule as it stands: F(10) makes 177 calls, F(20) 21,891 and F(25) 242,785, about 1.6 times more for each n. Let the recursion return a pair (F(n), F(n + 1)) instead: the pair for n comes from the pair for n − 1 with one addition, so there is one call for each n, but for n = 10^18 that is still 10^18 calls and a stack as deep:

```pseudo
function fib_pair(n)                            // n + 1 calls
    if n == 0
        return (0, 1)
    (a, b) = fib_pair(n - 1)
    return (b, (a + b) mod 1000000007)
```

If the pair (a, b) = (F(k), F(k + 1)) is known, then F(2k) = a × (2b − a) and F(2k + 1) = a² + b² (Wikipedia's identities F(2k) = F(k)(F(k + 1) + F(k − 1)) and F(2k − 1) = F(k)² + F(k − 1)²). The pair for 2k is (F(2k), F(2k + 1)), and the pair for 2k + 1 is one more addition. So the pair for n comes from the pair for n div 2, about log2 n calls:

```pseudo
function fib_pair(n)                            // about log2(n) calls: 61 for n = 10^18
    if n == 0
        return (0, 1)
    (a, b) = fib_pair(n div 2)
    c = a * ((2 * b - a) mod 1000000007) mod 1000000007         // F(2k)
    d = (a * a + b * b) mod 1000000007                          // F(2k + 1)
    if n is even
        return (c, d)
    return (d, (c + d) mod 1000000007)
```

> [!worked] F(13) and F(10)
> The calls go 13, 6, 3, 1, 0 and the pairs come back (0, 1), (1, 1), (2, 3), (8, 13), (233, 377): F(13) = 233. For n = 10 the pair for 5 is (5, 8), so F(10) = 5 × (16 − 5) = 55 and F(11) = 25 + 64 = 89. F(10^18) mod 10^9 + 7 is 209,783,453.

> [!mistakes]
> - Multiplying 2b − a when it is negative after the remainder: move it up first.
> - Returning only F(n): the doubling needs the pair.
> - Products near 10^18 in a type with 53 bits of precision.

## Print reverse string: before or after the call

The task: print a text backwards on one line, with a recursion in which the print comes after the call.

The slow way is a loop that walks the indexes from the last to the first, one step for each character:

```pseudo
function print_reverse_loop(text)               // n steps
    for i from length(text) - 1 down to 0
        print text[i]
```

Ask for the text from place i on. First call the recursion for place i + 1, which prints the rest backwards, and only then print text[i]. The base case is i equal to the length of the text. The last call returns first, so the last character is printed first. With the print before the call the text comes out in order. An index is used and not a slice, because a slice copies the rest of the text at every call:

```pseudo
function print_reverse(text, i)                 // one call per character
    if i == length(text)
        return
    print_reverse(text, i + 1)
    print text[i]
```

> [!worked] The text abc
> The calls go 0, 1, 2, 3, and the prints come back c, b, a: cba.

> [!mistakes]
> - Printing before the call: the text comes out in order.
> - Slicing the text at every call: n² characters are copied.
> - A text of thousands of characters in a language with a small stack.

## A recipe

1. **Write the rule as it stands, with its base case**, and count the calls: the base case stops it, and the calls are the cost.
2. **Make sure each call is closer to the base case** (n − 1, n div 2), and that the answer of the call is used.
3. **Look for the same call asked twice:** keep the answers, or walk up from the base case.
4. **Look for a call that can ask for half:** powers and Fibonacci numbers do, and then n costs log n.
5. **Return a pair** when two answers are needed together.
6. **Ask if the answer has a closed form:** a remainder, a formula, a bit trick.
7. **Check against the slow way** on many small inputs.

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
Figure: What to ask of a recursion after counting its calls.

> [!model] A staircase of calls. Each call waits on the step above it for an answer, and the answers climb back down the stairs. If two different steps wait on the same lower step, the lower step is visited twice, and a notebook by the stairs (the table) saves the second visit. If a step can skip to the middle of the remaining stairs, the staircase is only log n steps tall.

> [!say] "I write the rule with its base case and count the calls. For a power I halve the exponent and ask for the half once, so it is log n calls. For the digits I take the last digit and recurse on the rest, and I see that digit sums keep the remainder mod 9, so a magic number is n mod 9 equal to 1. For a rule with several calls I keep the answers or walk up from the start with a few variables. For a huge Fibonacci I return the pair of F(n) and F(n + 1) and halve n with the doubling identities. And for printing in reverse I put the print after the call."

## Key terms

- **Base case:** the input a recursion answers directly, so that it stops.
- **Recursive case:** the part that calls the function on something smaller.
- **Memoization:** keeping each answer the first time it is worked out, so that a repeated call is a look-up.
- **Exponentiation by squaring:** computing x^n from x^(n div 2), squared, in about log2 n steps.
- **Digital root:** the single digit reached by adding the digits again and again; for n above 0 it is 1 + (n − 1) mod 9.
- **Fast doubling:** finding F(n) from the pair (F(k), F(k + 1)) for k = n div 2, with F(2k) = a(2b − a) and F(2k + 1) = a² + b².
- **Call stack:** the frames of the calls that are waiting for an answer; its depth is the memory a recursion needs.

## Interview questions

### Compute x^n mod d for n up to 10^18. {basic}

Halve the exponent: x^n is the square of x^(n div 2), times x when n is odd, with the remainder taken at each step and the base case n = 0 giving 1 mod d. About log2 n calls, 61 for 10^18. Ask for the half once and keep it.

### How many calls does the naive recursive Fibonacci make, and how do you fix it? {tricky}

About 1.6^n (242,785 for n = 25). Keep the answers (a table: about 2n calls), or walk up with two variables (n steps, O(1) memory), or, for a huge n, return the pair (F(n), F(n + 1)) and halve n: about log2 n calls.

### How do you find the nth Fibonacci number for n = 10^18, modulo a prime? {tricky}

Fast doubling: with the pair (a, b) = (F(k), F(k + 1)), F(2k) = a(2b − a) and F(2k + 1) = a² + b²; the pair for n comes from the pair for n div 2, with one more addition when n is odd. Or the matrix [[1, 1], [1, 0]] to the power n by squaring. O(log n) arithmetic operations.

### Is a number magic: do repeated digit sums end in 1? {basic}

A digit sum keeps the remainder mod 9, because 10 is 1 mod 9. So the single digit it ends in is 1 + (n − 1) mod 9, and the number is magic exactly when n mod 9 is 1. O(1), against a chain of a few rounds.

### What is the difference between printing before and after the recursive call? {basic}

Before: the items come out in order, as the calls go down. After: they come out in reverse order, as the calls return, because the last call returns first. The call stack holds the items in between, one frame each, so the depth is the length of the list.

> [!cheat]
> - Power: x^n = (x^(n div 2))², times x if n is odd; base n = 0 gives 1 mod d; ask for the half once.
> - Digit sum: n mod 10 + digit_sum(n div 10), with digit_sum(0) = 0.
> - Magic: n mod 9 == 1 (digital root 1 + (n − 1) mod 9).
> - Several calls: a table (about 3n calls) or a loop with k variables (n steps).
> - Fibonacci for huge n: the pair, F(2k) = a(2b − a), F(2k + 1) = a² + b², about log2 n calls.
> - Print after the call: reverse; before the call: in order.

**Further reading:** Wikipedia, "Exponentiation by squaring" · Wikipedia, "Fibonacci sequence" · Wikipedia, "Digital root"
