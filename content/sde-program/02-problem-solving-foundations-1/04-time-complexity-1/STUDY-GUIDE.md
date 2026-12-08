# Time Complexity 1
*count how the work grows, not how long it takes*

> [!oneline] Big-O describes how a program's work grows as its input grows. Count how many times each loop runs, multiply what is nested, add what comes one after another, keep the biggest term and drop the constants.

## Why steps, and not seconds

A stopwatch measures your program, your computer, your language and whatever else was running at the time, all mixed together. Run the same code twice and you get two different times. Move it to a faster machine and every time shrinks, but the slow program is still slow, because the thing that makes it slow is still there.

Counting **steps** removes everything except the algorithm. A step is any small piece of work that takes a fixed amount of time: a comparison, an addition, reading one item of a list, one round of a loop body. We do not care exactly what counts as one step, because the next idea makes that detail disappear.

The question that matters is not "how many steps?" but **"how does the number of steps change when the input grows?"** The easiest way to see it is to double the input and compare.

| When n doubles, the steps... | Growth | Big-O | n = 10⁶ means about |
|---|---|---|---|
| stay the same | constant | O(1) | 1 step |
| go up by one | logarithmic | O(log n) | 20 steps |
| go up about 1.4 times | square root | O(√n) | 1,000 steps |
| double | linear | O(n) | 10⁶ steps |
| a little more than double | linearithmic | O(n log n) | 2 × 10⁷ steps |
| go up 4 times | quadratic | O(n²) | 10¹² steps |
| go up 8 times | cubic | O(n³) | 10¹⁸ steps |
| are squared | exponential | O(2ⁿ) | more than the atoms in the universe |

> [!model] Two ways to share news in a company of n people. You can tell your manager, who tells theirs, up to the top, and the news comes back down the tree: the trip grows with the depth of the tree, about log n levels. Or you can walk to every desk: n visits. Or you can make every person tell every other person in private: n² conversations. Double the company and the first plan gets one level longer, the second takes twice as long, and the third four times as long.

## From a step count to Big-O

Suppose you count the steps of a program exactly and get f(n) = 2n² + 30n + 400. For small inputs every term matters; in fact the constant 400 is the biggest of the three terms for every n up to 13. But watch the share of the work that the n² term does as n grows:

> [!worked] The biggest term takes over
> The share of 2n² + 30n + 400 that is done by its 2n² term:
>
> | n | Total steps | Share done by 2n² |
> |---|---|---|
> | 10 | 900 | 22.2% |
> | 100 | 23,400 | 85.5% |
> | 1,000 | 2,030,400 | 98.5% |
> | 1,000,000 | 2,000,030,000,400 | 100.0% (to one decimal) |
>
> For the inputs that matter, the large ones, the other terms are rounding errors. So f(n) is **O(n²)**.

Two rules turn any step count into its Big-O:

1. **Keep only the fastest-growing term.** 2n² + 30n + 400 becomes 2n².
2. **Drop its constant factor.** 2n² becomes n².

Why is it fair to drop the constant? Because it depends on things that are not the algorithm: how you count a step, which language you write in, how fast the computer is. A faster computer divides every count by the same number, and that changes no ratio. What no faster computer can change is the shape: doubling the input still quadruples the work.

Three more rules follow and save time:

- **Sum rule.** Two parts run one after the other: O(f) + O(g) = O(the bigger of f and g). A sort (n log n) followed by one pass (n) is O(n log n).
- **Product rule.** A part that runs inside a loop of n rounds: n × O(g) = O(n · g). A binary search (log n) for each of n items is O(n log n).
- **Different inputs keep different letters.** Work on a list of n and a list of m is O(n + m) or O(n · m), never just O(n).

The ranking you should know without thinking, slowest-growing first:

**1 < log n < √n < n < n log n < n² < n³ < 2ⁿ < n!**

```mermaid
flowchart TB
  Q["How does the loop variable move?|look at its update"]:::dark
  Q --> A["Adds a step|i + 3: O(n)"]:::blue
  Q --> B["Multiplies|i * 2: O(log n)"]:::green
  Q --> C["Square root|i * i <= n: O(√n)"]:::purple
  Q --> D["Fixed count|to 26: O(1)"]:::grey
  Q --> E["Loop inside|multiply"]:::orange
```
Figure: For a single loop, how its variable moves decides its number of rounds.

## The three bounds: O, Ω and Θ

Big-O is one of three related bounds. Each says how one function, f (your step count), compares with a simpler one, g (such as n²), once n is large enough.

- **f(n) = O(g(n))**, "Big-O": there are constants c > 0 and n₀ such that **f(n) ≤ c · g(n) for every n ≥ n₀**. f grows no faster than g. An upper bound.
- **f(n) = Ω(g(n))**, "Big-Omega": there are c > 0 and n₀ such that **f(n) ≥ c · g(n) for every n ≥ n₀**. f grows at least as fast as g. A lower bound.
- **f(n) = Θ(g(n))**, "Big-Theta": both at once. f grows exactly like g, up to constant factors. A tight bound.

```mermaid
flowchart LR
  F["Your step count f(n)"]:::dark --> U["f = O(g)|at most c · g, from n₀ on"]:::blue
  F --> L["f = Ω(g)|at least c · g, from n₀ on"]:::orange
  U --> T["f = Θ(g)|both: f grows like g"]:::green
  L --> T
```
Figure: An upper and a lower bound of the same shape together make a tight one.

The constant c absorbs the constant factors we decided to ignore, and n₀ lets the small inputs do whatever they like. A proof is just a choice of c and n₀ that makes the inequality true.

> [!worked] A proof from the definition
> **Claim:** n²/2 - 3n = Θ(n²).
>
> **Upper bound.** For every n ≥ 1, n²/2 - 3n ≤ n²/2. So c = 1/2 and n₀ = 1 prove O(n²).
>
> **Lower bound.** We want n²/2 - 3n ≥ c · n² for some c. Try c = 1/4: the inequality becomes n²/4 ≥ 3n, that is n ≥ 12. So c = 1/4 and n₀ = 12 prove Ω(n²).
>
> Both hold, so n²/2 - 3n = **Θ(n²)**. Notice that for n < 6 the function is negative or zero: n₀ is exactly there to let us ignore such small cases.

A quicker test, when it applies, is the ratio f(n) / g(n) as n grows:

| f(n) / g(n) as n grows | Then |
|---|---|
| settles at a positive number | f = Θ(g) |
| goes to 0 | f = O(g), but not Ω(g): g grows strictly faster |
| grows without limit | f = Ω(g), but not O(g): f grows strictly faster |

For f(n) = 2n² + 30n + 400 and g(n) = n², the ratio is 2 + 30/n + 400/n², which settles at 2: Θ(n²).

Two things follow that surprise people at first:

- **An upper bound can be loose.** 2n² + 30n + 400 is O(n²), and it is also O(n³) and O(2ⁿ): each of those is a true ceiling. It is not O(n), and it is not Θ(n³). When you describe an algorithm, give the tightest bound you can.
- **In conversation, "O" usually means Θ.** "Merge sort is O(n log n)" means "it takes about n log n". Use the word the same way in an interview, but be ready to explain the difference.

## Which input? Best, worst and average case

The bound and the case are two separate questions. The **case** chooses the input; the **bound** describes the work for it.

> [!worked] Looking up a name in a phone list
> The list has n entries in no particular order, and we compare the names one by one.
>
> - **Best case:** the name is first. 1 comparison: Θ(1).
> - **Worst case:** the name is last, or not there. n comparisons: Θ(n).
> - **Average case:** if the name is there and every position is equally likely, the expected number of comparisons is (1 + 2 + ... + n) / n = (n + 1) / 2: Θ(n).

The worst case is the default, for good reasons: it is a promise that holds for every input; a judge's hidden tests are chosen to hit it; and in production, the rare slow input is the one that times out a request. The average case matters when the worst case is very unlikely and you can say why: a hash table lookup is O(1) on average and O(n) only when many keys collide. The best case is rarely worth quoting: almost every algorithm is fast on some lucky input.

## Counting loop rounds

The method has four steps:

1. Find every loop, including the hidden ones inside a single line (a membership test on a list, a slice, a sort).
2. For each loop, count how many times it runs, from how its variable moves.
3. Nested loops multiply; when the inner loop's length depends on the outer variable, add up its lengths row by row. Loops one after another add.
4. Simplify: keep the biggest term, drop the constants.

Here are six loop shapes. Read each one and count its rounds before you look at the comment.

```pseudo
// A: a fixed step
for i from 0 to n - 1, step 5            // about n / 5 rounds: O(n)

// B: multiply by a fixed number
i = 1
while i < n
    i = i * 3                            // about log3(n) rounds: O(log n)

// C: the inner length depends on the outer variable
for i from 1 to n
    for j from 1 to i * i                // 1 + 4 + 9 + ... + n² rounds: O(n³)
        work()

// D: a halving loop inside a loop of n
for i from 1 to n
    j = n
    while j > 1
        j = j div 2                      // log2(n) rounds, n times over: O(n log n)

// E: up to the square root
i = 1
while i * i <= n
    i = i + 1                            // about √n rounds: O(√n)

// F: the inner step grows with the outer variable
for i from 1 to n
    for j from i to n, step i            // n/1 + n/2 + ... + n/n rounds: O(n log n)
        work()
```

> [!worked] The six loops, counted
> Each loop above, run with n = 100:
>
> | Loop | Rounds counted | Estimate |
> |---|---|---|
> | A, step 5 | 20 | n / 5 = 20 |
> | B, times 3 | 5 | log₃ 100 ≈ 4.2, rounded up |
> | C, j up to i² | 338,350 | n³ / 3 ≈ 333,333 |
> | D, halving inside n | 600 | n · ⌊log₂ n⌋ = 100 × 6 |
> | E, square root | 10 | √100 = 10 |
> | F, step i | 482 | n · ln n ≈ 461 |
>
> C is the trap for the eye: two loops, yet O(n³), because the inner one runs up to i² times. F is the trap the other way: two loops, yet only O(n log n), because the inner one takes bigger steps as i grows.

Loop F is worth remembering. Its rounds add up to n × (1 + 1/2 + 1/3 + ... + 1/n), and that sum in brackets, the **harmonic series**, grows like the natural log of n. The sieve of Eratosthenes, which crosses out the multiples of every number, has this shape and is even a little faster.

## Logarithms, made friendly

**log₂ n is the number of times you can halve n before you reach 1.** It is also the number of times you can double 1 before you pass n. That is the whole idea; the rest are consequences.

| n | 1,000 | 1,000,000 | 10⁹ | 10¹² | 10¹⁸ |
|---|---|---|---|---|---|
| log₂ n, about | 10 | 20 | 30 | 40 | 60 |

Every factor of a thousand adds only about 10. That is why algorithms that halve their problem at each step (binary search, balanced search trees, database indexes) stay fast at any size.

The rules you need:

- **The base does not matter in Big-O.** log₁₀ n = log₂ n / log₂ 10, and log₂ 10 ≈ 3.32 is a constant. So we write O(log n) with no base. A loop that divides by 10 or by 3 is as logarithmic as one that halves.
- **Powers come out in front.** log(n²) = 2 log n, and log(nᵏ) = k log n, so O(log n²) = O(log n).
- **Products become sums.** log(a · b) = log a + log b. This is why log 1 + log 2 + ... + log n = log(n!), which is about n log n.
- **Digits and bits are logarithms.** A positive number n has ⌊log₁₀ n⌋ + 1 decimal digits and ⌊log₂ n⌋ + 1 bits.

> [!worked] How many digits, how many bits?
> n = 2024. log₁₀ 2024 ≈ 3.31, so it has ⌊3.31⌋ + 1 = **4** digits. log₂ 2024 ≈ 10.98, so it has ⌊10.98⌋ + 1 = **11** bits (2024 is between 2¹⁰ = 1024 and 2¹¹ = 2048). A loop that strips one digit per round runs 4 times; one that strips one bit runs 11 times. Both are O(log n).

## Sums that come up again and again

When the inner loop's length changes from round to round, the total is a sum. Six of them cover most of what you will meet.

| Sum | Closed form | Big-O | Where it appears |
|---|---|---|---|
| 1 + 2 + 3 + ... + n | n(n + 1) / 2 | O(n²) | every pair; j from i to n |
| 1 + 4 + 9 + ... + n² | n(n + 1)(2n + 1) / 6 | O(n³) | an inner loop up to i² |
| n + n/2 + n/4 + ... + 1 | less than 2n | O(n) | work that halves each round |
| 1 + 2 + 4 + ... + 2ᵏ | 2ᵏ⁺¹ - 1 | O(2ᵏ), twice the last term | work that doubles each round |
| 1 + 1/2 + 1/3 + ... + 1/n | about ln n | O(log n) | inner step of i: loop F |
| log 1 + log 2 + ... + log n | log(n!) | O(n log n) | a growing halving loop |

The two geometric sums deserve a second look, because they behave in opposite ways from what people expect. Work that **halves** every round adds up to less than twice the first round: the first round dominates. Work that **doubles** every round adds up to less than twice the last round: the last round dominates. The next lecture uses the second fact to explain why appending to a list is cheap on average even though the list sometimes copies itself.

## Nested loops that are not n²

The size of a nested loop's work is the total number of inner rounds over the whole run. Usually that is (outer rounds) × (inner rounds per outer round). But when the inner loop **continues from where it stopped** instead of starting again, count its total movement instead.

> [!worked] Pairs with a small sum
> Count the pairs in the sorted list [1, 2, 4, 6, 9] whose sum is at most 8. Put i at the left end and j at the right end.
> - 1 + 9 = 10 is too big. Nothing pairs with 9 (1 is the smallest partner), so move j left.
> - 1 + 6 = 7 fits. Then 1 fits with **everything** from position i + 1 to j: 2, 4 and 6. Add j - i = 3 pairs and move i right.
> - 2 + 6 = 8 fits. Add j - i = 2 pairs (2 with 4 and 2 with 6). Move i right.
> - 4 + 6 = 10 is too big. Move j left. Now i = j: stop.
>
> **5 pairs** in 4 moves. Each move brings i and j one place closer, so the whole scan is at most n - 1 moves: **O(n)**, against n(n - 1) / 2 pair checks for the brute force.

```pseudo
function count_pairs_at_most(sorted_list, target)
    i = 0
    j = length(sorted_list) - 1
    count = 0
    while i < j
        if sorted_list[i] + sorted_list[j] <= target
            count = count + (j - i)      // i pairs with everything in i+1..j
            i = i + 1
        else
            j = j - 1                    // j is too big for every partner left
    return count
```

This is the **two-pointer** pattern. The general lesson is about counting, not about pairs: if a pointer only ever moves forward, its total movement is at most n, however the moves are spread across the outer rounds.

## Costs hidden in one line

The opposite mistake is to count a single line as one step when it is a loop in disguise. In Python and JavaScript:

| Operation | Cost | Why |
|---|---|---|
| value in list, list.includes(value) | O(n) | compares item by item |
| value in set or dict, set.has(value) | O(1) average | jumps to the slot by hashing |
| a slice such as list[1:] | O(n) | copies the items |
| insert or remove at the front | O(n) | shifts every other item |
| append or remove at the end | O(1) | nothing else moves |
| max(list), sum(list), list.index(value) | O(n) | each reads the whole list |
| sorting | O(n log n) | a comparison sort |
| s = s + piece, repeated | can be O(n²) in total | each new string may copy the old one |

> [!worked] The running-maximum report
> A report shows, for each of n days, the best sales figure so far. The first version does `best_so_far = max(sales[0..day])` for every day: an O(n) scan inside a loop of n, so 1 + 2 + ... + n = O(n²) reads. For three years of data (1,095 days) that is about 600,000 reads, and nobody notices. For one reading every second for a day (86,400 readings) it is about 3.7 billion. The fix keeps one variable: `best = larger of best and sales[day]`. One step per day: O(n).

## Reading the constraints

Time complexity is most useful **before** you write code. The constraints tell you how big n can be; a judge allows roughly one second, which is about 10⁷ to 10⁸ simple steps depending on the language. Together they tell you which complexities can pass.

| If n is at most | Aim for | Because |
|---|---|---|
| 10 to 12 | O(n!) | 12! is about 4.8 × 10⁸ |
| 20 to 25 | O(2ⁿ) | 2²⁰ is about 10⁶ |
| about 500 | O(n³) | 500³ is 1.25 × 10⁸ |
| about 5,000 | O(n²) | 5,000² is 2.5 × 10⁷ |
| about 10⁶ | O(n log n) | 2 × 10⁷ |
| about 10⁸ | O(n), with a fast language | 10⁸ |
| 10⁹ to 10¹⁸ | O(log n), O(√n) or O(1) | you cannot even read every value |

> [!worked] Which plan fits?
> The constraints say n ≤ 2 × 10⁵. Checking every pair is n²/2 = 2 × 10¹⁰ steps: hundreds of seconds. Sorting first and then using two pointers is n log n + n ≈ 2 × 10⁵ × 18 + 2 × 10⁵ ≈ 3.8 × 10⁶ steps: well under a second. The constraint chose the algorithm before you wrote a line.

> [!mistakes]
> - **Timing once and calling it the complexity:** a single time says nothing about growth. Compare n with 2n.
> - **Keeping constants and small terms:** O(3n² + n) is not wrong, but it is not simplified, and it hides what matters.
> - **Dropping constants when they decide:** two O(n log n) sorts can differ several times over in speed. Big-O says which wins eventually, not by how much.
> - **Confusing the bound and the case:** Big-O is not "the worst case"; the worst case of linear search is Θ(n).
> - **Squaring two different inputs:** n orders and m customers give O(n · m), not O(n²).
> - **Seeing two loops and saying n²:** count the inner loop's total. Loops C and F above, and two pointers, all break that rule of thumb.
> - **Missing hidden loops:** a membership test on a list, a slice, a front insert or max() inside a loop multiplies the work by n.
> - **Thinking only halving is logarithmic:** a loop that divides by 10, or by 3, is O(log n) too, not O(n).

> [!say] "The outer loop runs n times. The inner loop doesn't restart: its pointer only moves forward and never passes the end, so across the whole run it moves at most n times. That's n rounds of the outer loop plus n moves in total: O(n) time, and O(1) extra space because I only keep two indices and a counter. The brute force over all pairs would be n squared, about 10 to the 10 for these constraints, so it wouldn't pass."

## Key terms

- **Time complexity:** how the number of steps grows with the input size n.
- **Step:** a piece of work that takes a fixed time: a comparison, an addition, one loop round.
- **Growth rate:** how the steps change when n grows; the doubling test shows it.
- **Big-O, O(g):** an upper bound; f(n) ≤ c · g(n) from some n₀ on.
- **Big-Omega, Ω(g):** a lower bound; f(n) ≥ c · g(n) from some n₀ on.
- **Big-Theta, Θ(g):** a tight bound; both O(g) and Ω(g).
- **Dominant term:** the fastest-growing term of a step count.
- **Best, worst, average case:** the work on the luckiest, the unluckiest and a typical input.
- **Logarithm, log₂ n:** the number of halvings from n down to 1.
- **Harmonic series:** 1 + 1/2 + ... + 1/n, about ln n.
- **Geometric series:** a sum whose terms grow or shrink by a fixed factor; dominated by its largest term.
- **Two pointers:** two indices that only move in one direction each, for O(n) total movement.
- **Amortised cost:** the average cost per operation over a long run of them; the next lecture.

## Interview questions

### What does Big-O notation describe? {basic}

How the number of steps an algorithm takes (or the memory it uses) grows as its input grows, ignoring constant factors and smaller terms. It is about the shape of the growth, so it compares algorithms independently of the machine and the language. It does not give a time in seconds.

### Why do we drop constants and lower-order terms? {basic}

Constants depend on the machine, the language and on what we call one step; they do not change how the work grows. Lower-order terms become negligible as n grows: in 2n² + 30n + 400, the n² term does 98.5% of the work at n = 1,000. Big-O keeps only what decides the behaviour at large n.

### What is the complexity of a loop where i doubles until it reaches n? {basic}

O(log n). Starting at 1 and doubling, i passes n after about log₂ n rounds. The same holds for halving down from n, and for multiplying or dividing by any fixed number above 1: the base only changes a constant.

### Two loops one after the other, and two loops one inside the other: what is the difference? {basic}

One after the other, the costs add: O(n + m). One inside the other, the costs multiply: O(n · m), when the inner loop's length does not depend on the outer one. If it does, add up its lengths: for j from i to n, the total is n(n + 1) / 2.

### Explain O, Ω and Θ, and give an example of each that is not tight. {tricky}

O is an upper bound, Ω a lower bound, Θ both. 5n is O(n²) (a loose upper bound, true but not useful) and n² is Ω(n) (a loose lower bound). 5n is Θ(n): both bounds of the same shape hold. They are separate from best, worst and average case.

### Is an O(n²) algorithm always slower than an O(n log n) one? {tricky}

No. Big-O hides constants and only describes large n. For small inputs, a simple O(n²) method with tiny constants can win, which is why real sort functions switch to insertion sort for short runs. And an algorithm that is O(n²) in the worst case may be much faster on the inputs it actually gets.

### What is the complexity of: for i from 1 to n, for j from i to n step i? {tricky}

The inner loop runs about n / i times, so the total is n · (1 + 1/2 + ... + 1/n). The harmonic sum grows like ln n, so it is O(n log n), not O(n²). It is the shape of the sieve of Eratosthenes.

### This code has a loop inside a loop. Can it still be O(n)? {tricky}

Yes, if the inner loop's total work across the whole run is O(n): for example, when its pointer only moves forward and is never reset (two pointers, sliding window), or when the inner loop has a fixed length. Count total movement, not movement per round.

### A job took 1 minute with 10,000 records and 4 hours with 160,000. What would you suspect? {scenario}

16 times the input took about 256 times as long, which is 16 squared: the job is quadratic. The usual cause is a check that scans a growing list inside a loop over the records (`if x in list`). Replace the list with a set or a dict, and the job becomes linear: sixteen times the records then costs sixteen times the work, not 256 times.

### A teammate says their function is fast because it ran in 50 ms on the test data. What do you ask? {scenario}

How big the test data was, and what the largest real input is. Then I would count the complexity, or measure at n, 2n and 4n and look at the ratios. 50 ms at 1,000 items for an O(n²) function is about 50 seconds at 32,000.

### The constraints say n ≤ 10⁵. How do you pick an approach? {scenario}

A judge allows about 10⁷ to 10⁸ simple steps a second. n² is 10¹⁰, so any pair-by-pair approach is out; n log n is about 1.7 × 10⁶, so sorting, binary search per item, or a heap are fine; O(n) with a hash map is better still. I would aim for O(n log n) or better before writing code.

### You must find the first failing version among 10¹⁸ builds, with an expensive test. How many tests? {scenario}

If the builds go good, ..., good, bad, ..., bad, test the middle one and keep the half that contains the change: binary search. Each test halves the range, so about log₂ 10¹⁸ ≈ 60 tests. `git bisect` does exactly this over commits.

> [!cheat]
> - Double n: O(1) same, O(log n) +1, O(n) ×2, O(n log n) a bit over ×2, O(n²) ×4.
> - Keep the biggest term, drop the constant.
> - One after another: add. One inside another: multiply. Different inputs: different letters.
> - Fixed step: O(n). Multiply or divide: O(log n). i·i ≤ n: O(√n). Fixed count: O(1).
> - j from i to n: n²/2. Step i inside i: n log n. j to i²: n³.
> - O ≤, Ω ≥, Θ both; proof = find c and n₀.
> - log₂: 10³ → 10, 10⁶ → 20, 10⁹ → 30, 10¹⁸ → 60.
> - Halving sums: the first term rules. Doubling sums: the last term rules.
> - A pointer that never goes back: O(n) in total.
> - Hidden O(n): in on a list, slices, front inserts, max, index.
> - n ≤ 10⁵: O(n log n) or better.

**Further reading:** Antti Laaksonen, *Competitive Programmer's Handbook* (cses.fi/book), chapter 2, "Time complexity" · Cormen, Leiserson, Rivest and Stein, *Introduction to Algorithms* (4th edition, 2022), chapter 3, "Characterizing running times" · MIT OpenCourseWare 6.006, *Introduction to Algorithms* (2020), lecture 1 · Khan Academy, "Asymptotic notation" · Python wiki, "TimeComplexity".
