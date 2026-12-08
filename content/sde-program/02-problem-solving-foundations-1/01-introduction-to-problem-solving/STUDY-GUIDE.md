# Introduction to Problem Solving
*read the budget before you choose the recipe*

> [!oneline] solving a problem is a loop: understand it, solve it slowly but surely, count the work, and remove the waste, until the work fits the budget the constraints set.

## Why a method at all

Most people meet a new problem and start typing. It works on easy problems and fails, in the same two ways, on everything else: the code answers a slightly different question from the one asked, or it answers the right question too slowly. A method catches both before you press Submit.

The method has four steps, and you go round them more than once:

```mermaid
flowchart TD
  R["Read|input, output, constraints, edge cases"]:::blue --> B["Brute force|correct before fast"]:::green
  B --> C["Count the work|against the constraints"]:::orange
  C -->|too slow| W["Remove the waste|then stress test"]:::purple
  W --> C
  C -->|fits| E["Edge cases, then submit"]:::green
```
Figure: The problem-solving loop. The constraints decide when you can leave it.

None of this is new. In 1945 the mathematician George Pólya wrote *How to Solve It* around four steps: understand the problem, make a plan, carry it out, look back. Competitive programmers and interviewers ask for the same thing today, with one addition Pólya did not need: a computer gives you about a second.

## Reading a statement

A statement has five parts. Write each one down before you design anything.

| Part | What to write down | What it changes |
|---|---|---|
| Input | Type, and whether it can be empty, negative, repeated, sorted | Which edge cases exist |
| Output | Exactly what to return: a count, a value, a list, in what order | What "done" means |
| Constraints | The largest sizes and values | How much work you may do (next section) |
| Examples | Each sample worked by hand | Whether you read the problem right |
| Edge cases | Empty, one item, all equal, the extremes | The tests you will be failed on |

> [!worked] Reading "Minimum Picks"
> *From a list of integers, return the largest even number minus the smallest odd number. The list has at least one of each. 2 ≤ n ≤ 10⁵, values between -10⁹ and 10⁹.*
>
> - **Input:** a list of integers. Negative values are allowed, which matters: is -7 odd? Yes. Some languages say `-7 mod 2` is -1, not 1, so the test for "odd" must be "not divisible by 2", not "remainder is 1".
> - **Output:** one number, and it can be negative (largest even -10, smallest odd 3 gives -13).
> - **Constraints:** n up to 10⁵, so one pass. Values up to 10⁹, so the answer fits in an ordinary integer in every language.
> - **By hand:** [0, 2, 9, 3, 7, 4]: largest even 4, smallest odd 3, answer 1.
> - **Edge cases:** exactly one even and one odd; all evens negative; zero is even.

## Constraints are a budget

A judge gives your program about one second. A modern machine does a few hundred million simple steps a second in a fast language, and tens of millions in a plain Python loop. So count the steps your idea needs at the **largest** input and compare.

| Largest n | Work that fits | What that allows |
|---|---|---|
| about 10 | n! | Trying every ordering |
| about 20 | 2ⁿ | Trying every subset |
| about 500 | n³ | Three nested loops |
| about 5,000 | n² | Every pair |
| 10⁵ to 10⁶ | n log n, n | Sort once, or a single pass |
| about 10¹² | √n | A loop to the square root |
| about 10¹⁸ | log n | Halving each step |

> [!model] The constraint is the budget, the algorithm is the purchase. You would not look at sofas before checking what is in your account. Look at `n ≤ 10⁵` before you choose an algorithm, and every n² idea is off the shelf before you have spent a minute on it.

> [!worked] Three budgets
> - *"Count pairs that sum to k, n ≤ 2,000."* n² = 4 × 10⁶: checking every pair is fine.
> - *"Same, but n ≤ 2 × 10⁵."* n² = 4 × 10¹⁰: too slow. One pass with a set of values seen so far.
> - *"Count the factors of n, n ≤ 10¹²."* n steps is 10¹²: too slow. √n is 10⁶: fine.

The table is a first guess, not a law. A step that does real work (building a string, a dictionary lookup) costs more than one addition, and a slow language moves every row down. When the estimate is within a factor of ten of the limit, be careful; when it is a thousand times over, change the idea.

## Brute force comes first

A brute-force solution tries every candidate. It is usually slow and almost always right, and that is exactly why it comes first:

- **Correct is the hard part.** You can make a correct program faster; you cannot make a fast program correct by making it faster.
- **It checks your reading.** If the brute force gets an example wrong, you misread the problem, and finding that out took two minutes.
- **It is the referee.** Every faster version will be checked against it.

> [!worked] At Least Two Greater
> *Given distinct integers, return the values that have at least two values greater than them, in their original order.*
>
> The brute force: for every value, count how many values are greater, and keep it if the count is at least 2.

```pseudo
function at_least_two_greater_brute(nums)
    result = empty list
    for each x in nums
        greater = 0
        for each y in nums
            if y > x then greater = greater + 1
        if greater >= 2 then append x to result
    return result                        // n * n steps
```

Now remove the waste. Which values do **not** have two greater ones? Only the largest (nothing above it) and the second largest (one above it). Every other value has at least those two above it. So find the largest and second largest in one pass, and keep everything else.

```pseudo
function at_least_two_greater(nums)
    first = minus infinity               // the largest so far
    second = minus infinity              // the second largest so far
    for each x in nums
        if x > first then
            second = first
            first = x
        else if x > second then
            second = x
    result = empty list
    for each x in nums
        if x is not first and x is not second then append x to result
    return result                        // two passes: 2n steps
```

The trap is the update order: when a new largest arrives, the old largest becomes the second largest **before** it is overwritten.

## Counting the work in loops

You do not need a formula sheet. Five patterns cover almost every loop you will write in this track:

| Loop shape | Steps | Why |
|---|---|---|
| One loop over n items | n | Once each |
| Two loops one after the other | n + n = 2n | Add them; still "n work" |
| A loop inside a loop, both over n | n × n | Multiply them |
| Inner loop from 1 to i, outer to n | 1 + 2 + ... + n = n(n + 1)/2 | A triangle: still "n² work" |
| i goes up by 1 while i × i ≤ n | about √n | It stops at the square root |

> [!worked] Adding 1 to 100 like Gauss
> The story goes that young Carl Friedrich Gauss was told to add the numbers from 1 to 100, and answered at once. Write the sum forwards and backwards and add the two rows: 1 + 100, 2 + 99, 3 + 98, and so on. Every column makes 101, and there are 100 columns, so twice the sum is 100 × 101. The sum is 5,050. In general, 1 + 2 + ... + n = **n(n + 1)/2**. This is also how many numbers a triangle pattern with n rows prints, and how many steps a loop does when its inner part runs 1, then 2, then 3 times.

## Removing the waste: five moves

Faster algorithms are rarely magic. Most of them are a brute force with one kind of waste removed:

| The waste | The move | Example |
|---|---|---|
| The same question answered again and again | Answer it once and remember | Min and max found once, not per item |
| Candidates that cannot be the answer | Skip them or stop early | Odd numbers only, after checking 2 |
| Things that come in pairs | Visit one of each pair | Factors i and n / i |
| A pattern added step by step | Use a formula | 1 + ... + n = n(n + 1)/2 |
| Repeated searching | Sort once, or keep a set | "Have I seen k - x before?" |

> [!model] Look for the sentence you keep saying. If the brute force, explained out loud, contains the same question for every item ("is there anything smaller than this one?"), the answer to that question is what to compute once.

## Stress testing

When a clever solution is wrong and you cannot see why, let the computer find the input that breaks it. Generate small random inputs, run both versions, and stop at the first disagreement.

```pseudo
function stress_test(trials)
    repeat trials times
        nums = random list of length 0 to 8, values from -3 to 3
        if brute(nums) is not fast(nums) then
            print "they disagree on", nums, brute(nums), fast(nums)
            stop
    print "all agree"
```

Keep the inputs **small** (short lists, a narrow range of values) on purpose: a narrow range forces repeated values, where many bugs live, and a short failing input can be checked by hand in a minute.

## Factors come in pairs

A factor (divisor) of n divides it exactly. The brute force tries all n candidates. The observation that removes the waste: if i divides n, so does n / i. So factors come in **pairs** whose product is n, and in every pair the smaller one is at most √n.

```mermaid
flowchart LR
  N["n = 100|√100 = 10"]:::dark --> A["1 × 100"]:::blue
  N --> B["2 × 50"]:::blue
  N --> C["4 × 25"]:::blue
  N --> D["5 × 20"]:::blue
  N --> E["10 × 10|the middle: count once"]:::orange
```
Figure: The factor pairs of 100. Trying i from 1 to 10 finds every pair; 3, 6, 7, 8 and 9 do not divide 100.

Why is the smaller one at most √n? If both numbers of a pair were bigger than √n, their product would be bigger than √n × √n = n. So looping i while **i × i ≤ n** finds the smaller member of every pair, and the larger member comes for free as n / i.

```pseudo
function count_factors(n)
    count = 0
    i = 1
    while i * i <= n
        if n mod i is 0 then
            if i * i is n then count = count + 1     // the middle of a square
            else count = count + 2                   // i and n / i
        i = i + 1
    return count
```

To **list** the factors in increasing order, keep two lists: the small member of each pair goes in one, in the order you find it; the large member goes in the other. The large ones come out in decreasing order, so reverse that list before you join them.

```pseudo
function list_factors(n)
    small = empty list
    large = empty list
    i = 1
    while i * i <= n
        if n mod i is 0 then
            append i to small
            if i * i is not n then append n / i to large
        i = i + 1
    return small followed by large reversed
```

> [!worked] n = 36
> | i | 36 mod i | Pair found | Count |
> |---|---|---|---|
> | 1 | 0 | 1 and 36 | 2 |
> | 2 | 0 | 2 and 18 | 4 |
> | 3 | 0 | 3 and 12 | 6 |
> | 4 | 0 | 4 and 9 | 8 |
> | 5 | 1 | none | 8 |
> | 6 | 0 | 6, the middle | 9 |
>
> The loop stops at i = 7, because 49 > 36. Six steps instead of thirty-six.

## Primes and trial division

A **prime** is a whole number above 1 whose only factors are 1 and itself. To test one, look for a factor between 2 and √n; the first one you find proves n is not prime, so stop there. This is **trial division**.

```pseudo
function is_prime(n)
    if n < 2 then return false           // 0, 1 and negatives
    if n < 4 then return true            // 2 and 3
    if n mod 2 is 0 then return false    // even, and not 2
    i = 3
    while i * i <= n
        if n mod i is 0 then return false
        i = i + 2                        // odd candidates only
    return true
```

Three refinements, from the one you must know to the one that is a nice touch:

1. **Stop at √n.** Every composite number has a factor no bigger than its square root, by the same pairing argument as above.
2. **Only odd candidates after 2.** Half the work, for one extra line.
3. **Only 6k - 1 and 6k + 1 after 2 and 3.** Every whole number is 6k, 6k + 1, ..., 6k + 5. Four of those six forms are divisible by 2 or 3, so every prime above 3 is 6k - 1 or 6k + 1. Trying only those two forms is a third of the work.

> [!worked] 91 and 97
> - **91:** √91 is about 9.5. Try 3 (no), 5 (no), 7: 91 = 7 × 13. Not prime, found in three tries.
> - **97:** √97 is about 9.8. Try 3, 5, 7, 9: none divides. Stop at 11, because 121 > 97. Prime.

**Many primes at once.** To find every prime up to n, testing each number separately repeats a lot of work. The **sieve of Eratosthenes** turns it around: start with every number marked "maybe prime", and for each prime p cross out its multiples, starting from p × p (the smaller multiples were crossed out by smaller primes already).

```pseudo
function primes_up_to(n)
    maybe = list of n + 1 values, all true
    maybe[0] = false
    maybe[1] = false
    p = 2
    while p * p <= n
        if maybe[p] then
            for m from p * p to n in steps of p
                maybe[m] = false
        p = p + 1
    return every i where maybe[i] is true
```

**In the real world**, RSA encryption, used to keep web connections private, builds keys from two primes hundreds of digits long. Those primes are found with fast probabilistic tests (Miller–Rabin), because trial division would have to count to a number with hundreds of digits. The security depends on the reverse being hard: nobody knows a fast way to find the two primes again from their product.

## Square roots without floating point

"Find the integer square root of n" (the largest r with r × r ≤ n) is a small problem that teaches a big habit: **do not trust a floating-point square root of a big whole number.** A float has about 16 significant digits. For n = 10¹⁸ - 1 the true root is 999,999,999.9999..., and the float rounds it up to 10⁹, one too many. Whole-number multiplication has no such problem.

```pseudo
function integer_sqrt(n)                 // n >= 0
    r = 0
    while (r + 1) * (r + 1) <= n
        r = r + 1
    return r                             // about √n steps
```

About √n steps: a million for n = 10¹². A later lecture does it in about 40 steps with binary search, by halving the range of possible answers each time.

> [!mistakes]
> - **Coding before reading the constraints.** The idea that passes the samples is too slow for the hidden tests.
> - **Treating 1 as prime,** or forgetting that 2 is prime and even.
> - **Counting the root of a perfect square twice:** 36 seems to have 10 factors.
> - **Looping to a float square root:** off by one for large n. Use `i * i <= n`.
> - **Starting a maximum at 0:** a list of negative numbers then reports 0.
> - **Checking "odd" as remainder 1:** -7 mod 2 is -1 in some languages.
> - **Skipping the brute force:** then there is nothing to check the fast version against.

> [!say] "Let me restate it: given n up to 10¹², count its divisors. The brute force tries every number up to n, which is 10¹² steps, too slow. Divisors come in pairs i and n over i, and the smaller one is at most the square root, so I loop i while i squared is at most n and add two for each divisor, or one when i squared equals n. That is about a million steps. Edge cases: n equal to 1, and perfect squares."

## Key terms

- **Constraint:** a limit on the input's size or values; it sets the time budget.
- **Brute force:** trying every candidate; slow, but a correct baseline.
- **Edge case:** an input at the border of what is allowed.
- **Time Limit Exceeded:** a correct program that is too slow for the judge.
- **Stress test:** comparing a fast solution with a slow one on random inputs.
- **Factor (divisor):** a whole number that divides another exactly.
- **Factor pair:** two factors whose product is n; the smaller is at most √n.
- **Perfect square:** a whole number times itself, such as 36 = 6 × 6.
- **Prime:** a whole number above 1 with exactly two factors.
- **Composite:** a whole number above 1 that is not prime.
- **Trial division:** testing primality by trying factors up to √n.
- **Sieve of Eratosthenes:** all primes up to n by crossing out multiples.
- **Integer square root:** the largest r with r × r ≤ n.
- **Triangular number:** 1 + 2 + ... + n = n(n + 1)/2.

## Interview questions

### What do you do first when you get a problem you have not seen? {basic}

Restate it, confirm the input, output and constraints, and work an example by hand. Then state a brute force and its cost before looking for anything faster. Talking through this order shows the interviewer how you think, which is most of what they are grading.

### Why write the brute force when you know it is too slow? {basic}

It is correct, it proves you understood the problem, and it becomes the referee for the fast version in a stress test. In an interview it also earns credit early and gives you something to optimise out loud.

### How do constraints tell you which algorithm to use? {basic}

Count the steps at the largest input and compare with roughly a hundred million simple steps a second. n up to 10⁵ rules out comparing every pair (10¹⁰) and asks for one pass or a sort; n up to 10¹² for a single number asks for about √n.

### Count the divisors of n, with n up to 10¹². {scenario}

Divisors come in pairs i and n / i, and the smaller of each pair is at most √n. Loop i from 1 while i × i ≤ n, add 2 for each divisor and 1 when i × i = n. About 10⁶ steps. The edge cases are n = 1 (one divisor) and perfect squares.

### Why is checking up to √n enough to prove that n is prime? {tricky}

If n = a × b with both a and b greater than √n, then a × b would be greater than n, a contradiction. So a composite n always has a factor at most √n. If none is found up to there, n is prime.

### Is 1 a prime number? {tricky}

No. A prime has exactly two factors, and 1 has one. The definition is chosen so that every whole number above 1 breaks into primes in exactly one way; allowing 1 would add endless extra factorisations (6 = 2 × 3 = 1 × 2 × 3).

### Your code passes the samples but gets Time Limit Exceeded. What now? {scenario}

Count the work at the largest input, find the repeated work, and remove it. Before resubmitting, stress test the faster version against the slow one on small random inputs, so the speed-up does not cost correctness.

### Why not loop to the floating-point square root of n? {tricky}

A float holds about 16 significant digits, so the square root of a large whole number can be rounded to one more or one less than the true integer root. The loop then misses the last candidate or tries one too many. Multiplying whole numbers is exact: use i × i ≤ n, or an integer square root function.

### Find all the primes below ten million. {scenario}

Testing each number by trial division repeats work. Use the sieve of Eratosthenes: mark every number as possibly prime, and for each prime p cross out p × p, p × p + p, and so on. It runs in about n log log n steps, a fraction of a second for ten million.

### Which values have at least one smaller and one greater value in a list? {scenario}

Every value except the minimum and the maximum. Find both in one pass and count the values strictly between them; with repeated values, every copy of the minimum and of the maximum is excluded, and if all values are equal the answer is zero.

> [!cheat]
> - Read input, output, constraints and edge cases before any code.
> - The largest n is the budget: 10⁵ means one pass, 10¹² means √n.
> - Write the brute force first; it is the referee.
> - Nested loops multiply; a growing inner loop is n(n + 1)/2.
> - Look for the question you ask for every item: answer it once.
> - Factors pair up: loop i while i × i ≤ n, count a square's root once.
> - Prime: below 2 no; 2 and 3 yes; then odd i while i × i ≤ n.
> - Stress test fast against brute on small random inputs.

**Further reading:** George Pólya, *How to Solve It* (1945) · Antti Laaksonen, *Competitive Programmer's Handbook*, chapter 2 (free at cses.fi) · USACO Guide, "Time Complexity" · cp-algorithms, "Primality tests" and "Number of divisors" · Wikipedia, "Trial division" and "Sieve of Eratosthenes".
