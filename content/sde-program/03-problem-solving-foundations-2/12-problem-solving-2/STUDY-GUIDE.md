# Problem Solving 2
*building every answer one choice at a time: choose, explore, undo, and the cut that makes it finish*

> [!oneline] Backtracking builds each answer one choice at a time: make a choice, explore what follows, undo the choice, record a copy when the answer is complete, and stop a branch as soon as it cannot be completed. The cut separates it from trying everything and filtering: 8 pairs of parentheses take 6,917 calls instead of 65,536 strings, 8 queens take 2,057 calls instead of 16,777,216 boards, and where nothing can be cut, as for keypad letters, the cost is the size of the answer.

## What backtracking is

Some problems ask for **every** answer of some kind: every well-formed string of parentheses, every way to cut a word, every placement of queens. The answers are built from a sequence of **choices**, and the direct approach is to write out every complete candidate and test it. That wastes nearly everything, because most candidates break a rule early and are carried to the end for nothing.

**Backtracking** builds a candidate one choice at a time and checks the rule at every step. A partial candidate that breaks a rule, or that can be seen to be unable to be completed, is **abandoned** at once, together with every complete candidate that would have started with it. Then the last choice is undone and the next one tried: the search goes *back*, hence the name.

Every problem of this kind has four questions, and the answers are the design.

1. **What is one choice?** A letter, a place for a cut, a column.
2. **When is the answer complete?** When every choice has been made. That is when to record it.
3. **What makes a partial answer hopeless?** This is the rule that cuts. Some problems have none.
4. **What must be undone?** Whatever the choice changed that the caller expects back: a list, a used mark, a board.

```pseudo
function search(partial answer)
    if the answer is complete then
        record a COPY of it
        return
    for each choice that is allowed         // the rule that cuts is checked here
        make the choice
        search(the partial answer with the choice)
        undo the choice
```

The **copy** matters. The list being built is one list, changed and changed back, so recording it itself stores the same list every time, and by the end it is empty. A new string made with `text + letter` needs no copy and no undo, because it is a new value each time.

> [!worked] The copy trap on three numbers
> The search builds the orderings of 1, 2, 3 with a shared list `taken`. With a copy recorded, the six lists are 123, 132, 213, 231, 312 and 321. With `taken` recorded itself, the result is a list of six references to `taken`, and at the end `taken` is empty, so the result prints as **six empty lists**. The search was right and the answer is lost.

```mermaid
flowchart TD
  P["Build every answer|one choice at a time"]:::blue --> C{"Is the answer|complete?"}
  C -->|"yes"| R["Record a COPY,|return"]:::green
  C -->|"no"| L["For each|allowed choice"]:::orange
  L --> M["Make the choice"]:::orange
  M --> X["Explore:|recurse"]:::purple
  X --> U["Undo the choice"]:::orange
  U --> L
  L -->|"never leads to|an answer"| K["Cut: do not|make it"]:::pink
```
Figure: The search. The cut is the check in the loop, before the choice is made, and the undo is what lets the loop go on to the next choice.

> [!mistakes]
> - Recording the list being built and not a copy of it.
> - Forgetting the undo, so that items from one branch are still in the list in the next.
> - Checking the rule after the recursive call, or at the end only: the cut has to be before the choice is explored, or it saves nothing.
> - Cutting too much: a rule that rejects a partial answer that could have been completed loses answers. Check against trying everything on small inputs.

## Well-formed parentheses

List every string of n pairs of parentheses that is **well-formed**: every `)` closes an earlier `(`, and every `(` is closed. For n = 2 the answers are `(())` and `()()`. The string `())(` has two of each but is not well-formed, because its third character closes nothing.

The choices are characters, left to right. Two rules say what may be added:

- a `(` may be added while fewer than n have been used;
- a `)` may be added only while it would close an open one, that is, while the number of closes used is less than the number of opens used.

```pseudo
function build(text, opens, closes)
    if the length of text equals 2 times n then record text and return
    if opens is less than n then build(text plus "(", opens plus 1, closes)
    if closes is less than opens then build(text plus ")", opens, closes plus 1)
```

A string built by these rules can **always be completed**. Why? If fewer than n opens have been used, add one. If all n have been used and some are not yet closed, add closes. The rules never leave a string with no way forward, so every call leads to at least one answer and none is wasted.

```mermaid
flowchart TD
  A["(empty)"]:::blue --> B["("]:::blue
  B --> C["(("]:::blue
  B --> D["()"]:::blue
  C --> E["(()"]:::blue
  E --> F["(())"]:::green
  D --> G["()("]:::blue
  G --> H["()()"]:::green
```
Figure: The 8 calls for n = 2. Each box is a call; the green ones are the two answers. At every box the left branch adds an opening parenthesis and the right branch a closing one, when allowed.

The recursion adds `(` before `)`, and `(` comes before `)` in dictionary order, so the answers come out in dictionary order without sorting.

| n | Well-formed strings | Calls | All strings of 2n characters |
|---|---|---|---|
| 1 | 1 | 3 | 4 |
| 2 | 2 | 8 | 16 |
| 3 | 5 | 22 | 64 |
| 4 | 14 | 64 | 256 |
| 5 | 42 | 196 | 1,024 |
| 6 | 132 | 625 | 4,096 |
| 7 | 429 | 2,055 | 16,384 |
| 8 | 1,430 | 6,917 | 65,536 |

The counts are the **Catalan numbers**: C(2n, n) / (n + 1), so C(16, 8) / 9 = 12,870 / 9 = 1,430. The work is at least the size of the answer: 1,430 strings of 16 characters are 22,880 characters.

> [!worked] n = 3, by the rules
> Start empty. Add `(` three times: `(((`. Now no more opens may be added, and the closes `)))` follow: `((()))`. Go back to `(((`'s parent `((`, where a `)` is allowed: `(()`; then `(` again gives `(()(` and the closes follow: `(()())`; or `)` gives `(())`, then `(` and `)`: `(())()`. In the same way the branch that starts `()` gives `()(())` and `()()()`. Five strings, in the order they were found, which is dictionary order.

> [!mistakes]
> - Allowing a `)` whenever the closes are fewer than n. That builds `())(`.
> - Putting the `)` branch before the `(` branch: the answers are right and in the wrong order.
> - Sorting at the end, when the order of the loop already gives it.

## Keypad letters: a choice with no cut

On a phone keypad `2` is `abc`, `3` is `def`, `4` is `ghi`, `5` is `jkl`, `6` is `mno`, `7` is `pqrs`, `8` is `tuv` and `9` is `wxyz`. A string of digits could spell every string that takes one letter for each digit, in order.

The choices are letters, one digit at a time, and **every** letter of the key is allowed at every step. There is nothing to cut. The tree has one level for each digit and 3 or 4 branches at each, so there are as many strings as the product of the key sizes, and as many calls as the sum of the sizes of the levels.

```pseudo
function letter_combinations(digits)
    if digits is empty then return an empty list       // not one empty string
    found = an empty list
    function build(i, text)
        if i equals the length of digits then record text and return
        for each letter of the key of digits[i], in order
            build(i plus 1, text plus the letter)
    build(0, the empty string)
    return found
```

> [!worked] The digits 23
> The first digit gives `a`, `b` or `c`, and for each the second gives `d`, `e` or `f`. The strings are `ad ae af bd be bf cd ce cf`: 3 × 3 = 9. The calls are the root, 3 for the first level and 9 for the second: 13.

> [!worked] The digits 7777, and the size of the answer
> Each digit has 4 letters, so there are 4 × 4 × 4 × 4 = 256 strings. The calls are 1 + 4 + 16 + 64 + 256 = **341**, which is (4⁵ − 1) / 3. For eight digits of 4 letters it is 4⁸ = 65,536 strings and (4⁹ − 1) / 3 = 87,381 calls.

With nothing to cut, **the cost is the size of the answer**. The empty input is a special case: there are no digits and nothing to spell, so the answer is the empty list, and the recursion, which would return one empty string, is not started.

> [!mistakes]
> - Returning a list with one empty string for no digits.
> - Using a key for a digit that has no letters on the keypad.
> - Building the strings with a shared list and recording it without a copy.

## Orderings with repeats

List every **different** ordering of a list that may have repeated numbers. `[1, 1, 2]` has 3! = 6 orderings of its places and only 3 different lists, because the two ones can swap and nobody can tell: `[1, 1, 2]`, `[1, 2, 1]`, `[2, 1, 1]`.

The search for orderings fills the places one at a time with a number that has not been used yet, kept track of with a list `used`. With repeats it lists the same ordering several times, because the two copies of a number can each be put in the same place. The cure is to **fix the order of equal copies**: sort the numbers so equal ones are side by side, and let a number go into a place only if the equal number just before it in the sorted list is already used. The earlier copy then always goes first, and each ordering is listed once.

```pseudo
function unique_permutations(a)
    items = a sorted
    used = a list of "no", one for each item
    taken = an empty list
    found = an empty list
    function build()
        if the length of taken equals the length of items then
            record a COPY of taken
            return
        for i from 0 to the length of items minus 1
            if used[i] then skip
            if i is above 0 and items[i] equals items[i minus 1] and not used[i minus 1]
                then skip                          // an equal number goes first
            used[i] = yes, add items[i] to taken
            build()
            remove the last of taken, used[i] = no
    build()
    return found
```

> [!worked] The list 1, 1, 2, step by step
> The items sorted are 1, 1, 2. Place 0: item 0 (a 1) is taken. Place 1: item 1 (a 1; item 0 is used, so it may go) then place 2: the 2. Record `[1, 1, 2]`. Back in place 1: the 2, then place 2: item 1 (a 1; item 0 is used): record `[1, 2, 1]`. Back in place 0: item 1 equals item 0 and item 0 is **not used**, so it is **skipped**: the copy would only repeat what the first 1 gave. Item 2 (the 2) is taken; place 1: item 0, place 2: item 1: record `[2, 1, 1]`; back in place 1: item 1 is skipped for the same reason. In all there are 2 skips and 3 answers.

The number of different orderings is n! divided by the product of the factorials of the counts of the repeated numbers: 3! / 2! = 3 for `[1, 1, 2]`; 4! / (2! × 2!) = 6 for `[1, 1, 2, 2]`; 6! / (2! × 2! × 2!) = **90** for `[1, 1, 2, 2, 3, 3]`, found in 271 calls. The opposite test, skip when the equal number before **is** used, gives the right lists too (it uses equal numbers in reverse order) but takes 550 calls for the same list, the extra ones being dead ends.

> [!mistakes]
> - Forgetting to sort: equal numbers must be side by side for the rule to work.
> - Skipping every number equal to its neighbour regardless of `used`: the second copy can then never be used, and orderings are lost.
> - Recording `taken` without a copy.

## Cutting a string into palindromes

List every way to cut a string into pieces that are all **palindromes** (they read the same backwards). `aab` can be cut as `a | a | b` and as `aa | b`. It cannot be cut as `a | ab` or as `aab`, because `ab` and `aab` are not palindromes.

A string of n letters has n − 1 places where a cut may be made or not, so 2ⁿ⁻¹ sets of cuts, and trying them all costs that much. The choices are better thought of as **where the next piece ends**: from the position `start`, try each end after it, look at the piece between them, and go on only if it is a palindrome. A piece that is not a palindrome can never be part of an answer, so no branch is started from it.

```pseudo
function partition_palindromes(s)
    found = an empty list
    function build(start, pieces)
        if start equals the length of s then record a COPY of pieces and return
        for each end from start plus 1 up to the length of s
            piece = the letters of s from start up to end
            if piece reads the same backwards then
                add piece to pieces
                build(end, pieces)
                remove the last of pieces
    build(0, an empty list)
    return found
```

> [!worked] The string aab, call by call
> `build(0)`: the piece `a` is a palindrome; `build(1)`: the piece `a`; `build(2)`: the piece `b`; `build(3)`: the string is used up, record `a | a | b`. Back in `build(1)`: the piece `ab` is not a palindrome, so nothing is started from it. Back in `build(0)`: the piece `aa` is a palindrome; `build(2)`: the piece `b`; `build(3)`: record `aa | b`. The piece `aab` is not a palindrome. In all 6 calls and 2 answers.

The ends are tried in increasing order, so shorter first pieces come first. A string of one repeated letter has every cut allowed: 2¹¹ = 2,048 ways for 12 letters, in 4,096 calls. A string with no palindrome longer than one letter has exactly one way: for `abcdefghijkl` the search makes 13 calls, where there are 2,048 sets of cuts. And `abacabacabac` has 39 ways in 131 calls.

The test of a piece costs its length. For long strings, work out once which pieces are palindromes (a table indexed by the start and the end) so each test is constant: that is the next step, in the lectures on dynamic programming.

> [!mistakes]
> - Recording `pieces` without a copy.
> - Forgetting to remove the last piece after the recursive call.
> - Testing the whole rest of the string and not the piece.

## Queens

Put n queens on an n by n board so that no two attack each other. A queen attacks her whole row, her whole column and both diagonals. In how many ways can it be done? On the 8 by 8 board there are 92 (Wikipedia's article on the puzzle says so, and that there are 12 if rotations and reflections count as one).

Two queens in a row attack each other, so **every row has exactly one queen**, and the only choice is which column. Place the queens from the top, one row at a time, and for each row try the columns from the left. A square is **safe** if no queen already placed is in its column or on a diagonal. A queen at row r2 and column c2 attacks the square at row r and column c on a diagonal when the columns differ by as much as the rows: |c − c2| = r − r2.

```pseudo
function count_queens(n)
    cols = an empty list           // cols[r] is the column of the queen in row r
    count = 0
    function safe(r, c)
        for each row r2 from 0 to r minus 1
            if cols[r2] equals c or |c minus cols[r2]| equals r minus r2 then return no
        return yes
    function place(r)
        if r equals n then count = count plus 1 and return
        for each column c from 0 to n minus 1
            if safe(r, c) then
                add c to cols
                place(r plus 1)
                remove the last of cols
    place(0)
    return count
```

> [!worked] The board of 4, event by event
> Rows and columns are counted from 1. The first queen goes on row 1, column 1. Row 2: column 1 is the same column and column 2 is on a diagonal, both skipped; column 3 is safe, so a queen goes there. Row 3: every column is attacked (columns 1 and 3 are in line with queens, columns 2 and 4 are on diagonals of the queen of row 2): a **dead end**. The queen of row 2 is taken off. Row 2, column 4 is safe: placed. Row 3: column 1 attacked, column 2 safe: placed. Row 4: all four columns attacked: a dead end. Undo, and row 3 has no more columns. Undo the queen of row 2: none left. Undo the first queen. The search goes on with row 1, column 2, and finds the first solution at the 41st event: queens at columns 2, 4, 1, 3. The second solution is 3, 1, 4, 2, the mirror image. In all 17 calls for 2 solutions.

| n | Solutions | Calls (nodes) | n to the power n | n! |
|---|---|---|---|---|
| 1 | 1 | 2 | 1 | 1 |
| 2 | 0 | 3 | 4 | 2 |
| 3 | 0 | 6 | 27 | 6 |
| 4 | 2 | 17 | 256 | 24 |
| 5 | 10 | 54 | 3,125 | 120 |
| 6 | 4 | 153 | 46,656 | 720 |
| 7 | 40 | 552 | 823,543 | 5,040 |
| 8 | 92 | 2,057 | 16,777,216 | 40,320 |

The two right-hand columns are what the slow ways would look at: every choice of a column for each row (n to the power n), or every ordering of the columns (n!), which at least has no two queens in a column. The search with its cut looks at the calls column.

> [!mistakes]
> - Checking only the columns, or only one diagonal.
> - Comparing the columns' difference with the wrong row difference.
> - Forgetting to take the queen off after the recursive call.

## The size of the answer

The calls are not the whole cost. Writing the answers costs their size, and for some problems that is what decides it.

| Problem | Answers | Calls | The slow way's candidates |
|---|---|---|---|
| Parentheses, n = 8 | 1,430 | 6,917 | 65,536 strings |
| Keypad, eight digits from 7 and 9 | 65,536 | 87,381 | 65,536, nothing to cut |
| Orderings of 1, 1, 2, 2, 3, 3 | 90 | 271 | 720 orderings of the places |
| Palindromes of `abcdefghijkl` | 1 | 13 | 2,048 sets of cuts |
| Queens, n = 8 | 92 | 2,057 | 16,777,216 boards, or 40,320 orderings |

Where the cut can happen near the root of the tree, the calls are far fewer than the candidates. Where it cannot, as with the keypad, the work is the size of the answer. Wikipedia's article on backtracking puts it this way: pruning works best when the rejection test fires close to the root, and a test that never fires makes the search equivalent to brute force.

**Counting without listing.** If a problem asks only **how many**, a formula may exist: the Catalan numbers for parentheses, n! divided by the product of the factorials of the repeats for orderings, 2ⁿ⁻¹ for the cuts of a string of one letter, and the product of the key sizes for the keypad. Queens has no simple formula, so the search counts them, with a counter in place of the list. Ask first whether the problem wants the list or the count.

**Checking a search.** The method of the last lecture applies: write the version that tries everything and filters, for small inputs, and compare the two on every small input you can generate. A cut that is too eager loses answers, and only the comparison will show it.

## A recipe

1. Answer the four questions: the choice, the complete answer, the rule that cuts, what must be undone.
2. Write the template: if complete, record a copy; for each allowed choice, make it, explore, undo.
3. Put the rule before the recursive call, so that a hopeless choice is never explored.
4. Decide the order of the loop: it is the order of the output.
5. Check against trying everything on small inputs.
6. Count the calls on a middle-sized input, and compare them with the candidates of the slow way.

> [!model] Finding the way through a maze with a ball of string. At each junction you take a path; at a dead end you wind the string back to the last junction and take the next path. The string is the list you undo, the junctions are the choices, and the dead ends are the cuts. You never walk a path again after it has failed, and you never keep a map of paths you have not walked.

> [!say] "I'd answer four questions: what is a choice, when is the answer complete, what makes a partial answer hopeless, and what do I have to undo. Then it's the same template each time: record a copy when it's complete, otherwise for each allowed choice make it, recurse, undo. The cut is the check before the recursive call, and that's what separates it from brute force. I'd also say how big the output is, since that's a lower bound, and I'd test it against try-everything-and-filter on small inputs."

## Key terms

- **Backtracking:** building an answer one choice at a time, and going back (undoing the choice) when a partial answer cannot be completed.
- **Choose, explore, undo:** make a choice, recurse, then take the choice back so the next one starts clean.
- **Cut (pruning):** not making a choice, or stopping a branch, because no answer can come of it.
- **Partial answer:** the choices made so far.
- **Complete answer:** a partial answer with every choice made; this is what is recorded, as a copy.
- **Dead end:** a partial answer that cannot be completed.
- **Well-formed parentheses:** every `)` closes an earlier `(` and every `(` is closed.
- **Catalan number:** the number of well-formed strings of n pairs of parentheses, C(2n, n) / (n + 1).
- **Different orderings:** the orderings counted once for each list they spell: n! divided by the product of the factorials of the repeats.
- **Palindrome:** a string that reads the same forwards and backwards.
- **Safe square:** a square that no queen already placed attacks.

## Interview questions

### Generate all combinations of n pairs of well-formed parentheses. {basic}

Build the string left to right. Add `(` while fewer than n have been used, and `)` while the closes are fewer than the opens. Record the string at length 2n. There are Catalan(n) = C(2n, n) / (n + 1) strings, every call leads to at least one of them, and the work is proportional to the output. The strings come out in dictionary order if `(` is tried first.

### Return all the letter combinations of a phone number. {basic}

One recursion level for each digit, a loop over the letters of its key, and record when every digit has a letter. Return an empty list for an empty input. The count is the product of the key sizes, 3 or 4 each, and there is nothing to cut, so the cost is the size of the answer.

### Return all the different permutations of a list with duplicates. {tricky}

Sort, keep a `used` array, and skip an item that equals the one before it when that one is unused: equal copies are then used in order and no ordering is listed twice. The number of orderings is n! over the product of the factorials of the counts. Without the skip the same list would appear once for every way to swap equal numbers.

### Partition a string into palindromes in every way. {tricky}

Choose where the next piece ends and recurse only if the piece is a palindrome; record a copy of the pieces when the string is used up. At most 2ⁿ⁻¹ ways. To make the palindrome test constant, precompute a table of which pieces are palindromes.

### Count the ways to place n queens so that none attack each other. {scenario}

One queen in each row, a column tried at a time. A square is used only if no queen already placed is in its column or on a diagonal (|c − c2| = r − r2). Undo after each call. The answer is 92 for n = 8, found in 2,057 calls where trying every choice of a column for each row would look at 16,777,216 boards. A faster version keeps the used columns and diagonals as bit sets.

### What is backtracking, and how is it different from brute force? {scenario}

Backtracking builds a solution one choice at a time and abandons a partial solution as soon as it can tell that it cannot be completed. Brute force generates every complete candidate and tests it. Backtracking can be much faster because one failed test removes a whole subtree, but it is no better than brute force when the test never fails early.

### Your search returns a list of empty lists. What went wrong? {scenario}

It recorded the list being built and not a copy of it. The list is changed and changed back, so every entry of the result is the same list, empty when the search ends. Record a copy (`list(taken)`, or a slice) when the answer is complete.

> [!cheat]
> - Four questions: the choice, when it is complete, the rule that cuts, what to undo.
> - Template: complete → record a COPY; else for each allowed choice: make, explore, undo.
> - Parentheses: `(` while opens < n; `)` while closes < opens; Catalan(n) strings; n = 8: 1,430 strings, 6,917 calls.
> - Keypad: a letter for each digit; nothing to cut; product of the key sizes; return [] for no digits.
> - Repeats: sort; skip an item equal to the one before it when that one is unused; n! / (product of c!).
> - Palindrome cuts: choose where the next piece ends; go on only if the piece is a palindrome; 2ⁿ⁻¹ at most.
> - Queens: one per row; safe = different column and |c − c2| ≠ r − r2; 1, 0, 0, 2, 10, 4, 40, 92; n = 8: 2,057 calls.
> - The output size is a lower bound; the cut helps when it fires near the root.
> - Check against try-everything-and-filter on small inputs.

**Further reading:** Wikipedia, "Backtracking", "Eight queens puzzle" and "Catalan number"
