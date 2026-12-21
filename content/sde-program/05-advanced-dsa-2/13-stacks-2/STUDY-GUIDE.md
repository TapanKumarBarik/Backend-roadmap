# Stacks 2
*postfix expressions, the monotonic stack, histograms and counting subarrays*

> [!oneline] A stack keeps what is waiting. A monotonic stack keeps it in order, so a new item pops exactly the ones it settles, and each popped item gets its answer at that moment. Every item is pushed once and popped at most once, so the pass is O(n). The same stack evaluates postfix, converts infix to postfix, finds the next greater value, the largest rectangle in a histogram, and the borders that count the subarrays of each element. Check the empty stack, equal values, and what is left at the end.

## Evaluating a postfix expression

The task: an expression is a list of tokens, each an integer or one of the four operators, with every operator after its two operands. Return its value. Division truncates toward zero.

The slow way finds the first operator, applies it to the two numbers before it, replaces the three tokens by the result and starts again from the front. Every round searches from the beginning: 2,000 numbers followed by 1,999 plus signs take 2,000,999 looks.

The operands of an operator are the two most recent results that are not used yet: a stack. Push every number. An operator pops twice, applies itself and pushes the result. One number is left. The first number popped is the right operand. Division must truncate toward zero: the floor division of Python gives minus 4 for minus 7 over 2, where the answer is minus 3.

```pseudo
function evaluate(tokens)                       // one pass, O(n)
    stack = empty
    for each token t in tokens
        if t is an operator
            b = pop from stack                  // the right operand comes off first
            a = pop from stack
            push (a applied with t to b) on stack
        else
            push the integer of t on stack
    return the one number left in stack

function divide(a, b)                           // truncates toward zero
    q = absolute value of a, divided by absolute value of b, rounded down
    if a and b have the same sign return q
    return minus q
```

> [!worked] 2 1 + 3 *
> Push 2, push 1. The plus pops 1 and then 2 and pushes 3. Push 3. The product pops 3 and 3 and pushes 9. The answer is 9.

> [!mistakes]
> - Applying the operator with the operands the wrong way round.
> - Flooring a negative division.
> - Treating a negative number such as minus 11 as an operator.

## Infix to postfix

The task: convert an expression with single-letter operands, the operators plus, minus, times, divide and power, and brackets, to postfix. Power is the tightest and groups to the right; the others group to the left.

The slow way splits at the operator applied last (the loosest outside every bracket, the last of its kind except for power), and writes the postfix of the left part, of the right part and then the operator. Each level scans its whole part again: 799 characters of a plus a plus a and so on take 159,999 looks.

The letters keep their order, so a letter goes to the output at once. Only operators wait on a stack, until something that binds less tightly, a closing bracket or the end shows that their right operand is finished. A new operator first pops every operator on top that binds at least as tightly: higher precedence, or equal precedence when the new operator groups to the left. An opening bracket is never popped by an operator.

```pseudo
function to_postfix(text)                       // one pass, O(n)
    output = empty list
    ops = empty stack
    for each character ch in text
        if ch is "("
            push ch on ops
        else if ch is ")"
            while top of ops is not "("
                append (pop from ops) to output
            pop from ops                        // drop the "("
        else if ch is an operator
            while ops is not empty and top of ops is not "("
                top = precedence of the top of ops
                if top > precedence of ch or (top is equal and ch is not power)
                    append (pop from ops) to output
                else
                    stop the loop
            push ch on ops
        else
            append ch to output
    while ops is not empty
        append (pop from ops) to output
    return output joined into a string
```

> [!worked] a+b*c-d
> Output a. Push plus. Output b. The times binds tighter than the plus, so it is pushed. Output c. The minus pops the times, then the plus (equal precedence, left): output is abc*+. Push minus. Output d. At the end pop the minus. The answer is abc*+d-.

> [!mistakes]
> - Popping for equal precedence when the operator is power.
> - Popping an opening bracket.
> - Forgetting the operators left on the stack at the end.
> - Sending the operands to the stack.

## The next greater and the nearest smaller value

The task: for each element, the first element to its right that is strictly greater (or minus 1), and for each element the nearest element to its left that is strictly smaller (or minus 1).

The slow way walks from every element until it finds the answer. For a descending list of 3,000 values every element walks to the end and finds nothing: 4,498,500 looks.

Read the values from left to right and keep the positions that are still waiting for their answer on a stack. The waiting values never go up from the bottom to the top: a waiting value smaller than the one above it would already have been answered by it. So a new value is the answer of every waiting value smaller than itself, and those are on top: pop them and give each the new value; then push the new position. Each position is pushed once and popped at most once: 3,000 steps for the descending list.

For the nearest smaller on the left, keep the values that could still be an answer. A new value makes every value on the stack that is greater than or equal to it useless: pop them. The top is the answer, read before the push.

```pseudo
function next_greater(a)                        // O(n)
    answer = list of minus 1, as long as a
    stack = empty                               // positions that are waiting
    for each position i and value v in a
        while stack is not empty and a[top of stack] < v
            answer[pop from stack] = v
        push i on stack
    return answer

function nearest_smaller(a)                     // O(n)
    answer = empty list
    stack = empty                               // values, going up to the top
    for each value v in a
        while stack is not empty and top of stack >= v
            pop from stack
        append (top of stack, or minus 1 if empty) to answer
        push v on stack
    return answer
```

> [!worked] next greater of 4 5 2 10
> Push position 0 (value 4). The 5 is greater than 4: the answer of the 4 is 5; push the 5. Push the 2 (smaller than the 5). The 10 is greater than 2: the answer of the 2 is 10; greater than 5: the answer of the 5 is 10; push the 10. What is left, the 10, gets minus 1. The answer is 5, 10, 10, minus 1.

> [!mistakes]
> - Using at most instead of less than: equal values would answer each other.
> - Pushing values instead of positions, so the answer cannot be placed.
> - Reading the nearest smaller after the push.
> - Forgetting minus 1 for what is left on the stack.

## The largest rectangle in a histogram

The task: bars of width 1 stand side by side with given heights. Return the area of the largest rectangle that fits inside the bars.

The slow way takes every bar as the lowest bar of the rectangle and stretches it left and right while the neighbours are at least as tall. It is right, but a histogram of 2,000 equal bars takes 3,998,000 looks.

The widest rectangle in which a bar is the lowest runs from the nearest lower bar on its left to the nearest lower bar on its right. A stack of bars with going-up heights finds both in one pass: when bar i is not higher than the top, i is the right border of the top and the bar below it is its left border. So compute the area at the moment of the pop. A last bar of height zero pops what is left.

```pseudo
function largest_rectangle(heights)             // O(n)
    best = 0
    stack = empty                               // positions with going-up heights
    for i from 0 to the number of bars           // one past the end: a bar of height 0
        now = heights[i], or 0 when i is past the end
        while stack is not empty and heights[top of stack] >= now
            height = heights[pop from stack]
            left = top of stack, or minus 1 if empty
            best = larger of best and height * (i - left - 1)
        push i on stack
    return best
```

> [!worked] 2 1 5 6 2 3
> Push 0 (height 2). The 1 pops bar 0: left is minus 1, width 1 - (-1) - 1 = 1, area 2; push 1. Push 2 and 3 (heights 5 and 6). The next 2 pops bar 3 (height 6, left 2, width 4 - 2 - 1 = 1, area 6) and bar 2 (height 5, left 1, width 4 - 1 - 1 = 2, area 10); push 4. Push 5. The final zero pops bar 5 (area 3), bar 4 (height 2, left 1, width 6 - 1 - 1 = 4, area 8) and bar 1 (height 1, left minus 1, width 6, area 6). The best is 10.

> [!mistakes]
> - Forgetting the last bar of height zero.
> - Width i minus left instead of i minus left minus 1.
> - Using the position of the popped bar as its left border.

## The largest rectangle of ones in a matrix

The task: a matrix of zeros and ones. Return the area of the largest rectangle that holds only ones.

The slow way tries every pair of corners and checks with a table of sums that all the cells are ones: 672,400 rectangles for a 40 by 40 matrix.

Go row by row. For each column keep the number of ones straight above the cell, itself included, and reset it to zero at a zero. The numbers of a row are the heights of a histogram, and a rectangle of ones with its bottom edge on that row is a rectangle in that histogram. Run the histogram routine on every row and keep the best: one visit to every cell.

```pseudo
function maximal_rectangle(matrix)              // O(rows * columns)
    if matrix is empty return 0
    heights = list of zeros, one for each column
    best = 0
    for each row in matrix
        for each column j
            if row[j] is 1 then heights[j] = heights[j] + 1 else heights[j] = 0
        best = larger of best and largest_rectangle(heights)
    return best
```

> [!worked] the matrix 10100 / 10111 / 11111 / 10010
> The heights after the rows: 1 0 1 0 0; then 2 0 2 1 1; then 3 1 3 2 2; then 4 0 0 3 0. The largest rectangle in 3 1 3 2 2 has height 2 and width 3 (columns 2 to 4): area 6, and no other row does better.

> [!mistakes]
> - Not resetting the height at a zero.
> - Measuring only the last row.
> - Not handling an empty matrix.

## The sum of max minus min over all subarrays

The task: return the sum, over all subarrays, of the largest value minus the smallest value, modulo 1,000,000,007.

The slow way takes every subarray and tracks its largest and smallest value: 2,001,000 subarrays for 2,000 values.

The sum of max minus min is the sum of all the maxima minus the sum of all the minima, and the sum of the maxima is counted element by element. The element at position i is the largest in the subarrays that start after its nearest greater element on the left and end before its nearest greater element on the right: (i - left) * (right - i) of them. The same stack finds both borders. For equal values a subarray must be counted once: pop while the top is less than or equal to the new value, so the left border is strict and the right border is not. The minimum of a subarray is minus the maximum of the negated values, so the answer is the sum of the maxima of the list plus the sum of the maxima of the negated list.

```pseudo
function sum_of_max(values)                     // O(n)
    n = number of values
    left = list of minus 1, right = list of n   // borders
    stack = empty
    for i from 0 to n - 1
        while stack is not empty and values[top of stack] <= values[i]
            right[pop from stack] = i
        left[i] = top of stack, or minus 1 if empty
        push i on stack
    return the sum over i of values[i] * (i - left[i]) * (right[i] - i)

function max_and_min(a)
    return (sum_of_max(a) + sum_of_max(a negated)) modulo 1,000,000,007
```

> [!worked] 1 2 3
> The sum of the maxima is 1 + 2 + 3 + 2 + 3 + 3 = 14. For the negated list minus 1, minus 2, minus 3 the maxima are minus 1, minus 2, minus 3, minus 1, minus 2, minus 1 = minus 10. The answer is 14 + (minus 10) = 4.

> [!mistakes]
> - Strict comparisons on both sides: a subarray with equal maxima is counted twice or not at all.
> - Forgetting the modulo.
> - Listing the subarrays: O(n squared).

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| an expression with operators after their operands | a stack of numbers; an operator pops two | O(n) |
| brackets and precedence | a stack of operators that wait | O(n) |
| the next greater or smaller value | a monotonic stack of what is waiting | O(n) |
| the largest rectangle in a histogram | the stack, with the area at the pop | O(n) |
| the largest rectangle of ones | a histogram for every row | O(rows * columns) |
| a sum over all subarrays | count the subarrays of each element | O(n) |

## A recipe

1. **Say what is waiting**: an operator, a value without an answer, a bar without a lower neighbour.
2. **Decide the order** of the stack and what a new item pops.
3. **Decide when the answer is read**: at the pop, or before the push.
4. **Be strict on one side only** when equal values must not be counted twice.
5. **Add a sentinel**, a last bar of height zero, so that what is left is measured too.
6. **Answer for what is left** on the stack: minus 1, or the end of the array.
7. **Check against the slow way** on many small random inputs, with equal values and zeros.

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
Figure: Choosing what a stack keeps, and when its answer is read.

> [!model] Four people stand in a row with heights 4, 5, 2 and 10. Each looks to the right for the first taller person. The 4 sees the 5 at once; the 5 has to look past the 2 to the 10; the 2 sees the 10. When the 10 arrives it answers everyone who is still waiting and is shorter: that is the stack.

> [!say] "A stack keeps what is waiting, and a monotonic stack keeps it in order, so a new item pops exactly what it settles and each popped item gets its answer at that moment. Every item is pushed once and popped at most once, so it is O(n). For postfix I push numbers and an operator pops two, the right operand first, with the division truncating toward zero. For infix to postfix the letters go out at once and the operators wait: a new operator pops the ones that bind at least as tightly, never a bracket. For the next greater I keep waiting positions and pop what the new value beats. For the largest rectangle, a popped bar has the bar that pops it as the right border and the bar below it as the left border, and a zero at the end pops the rest; a matrix is a histogram for every row. For the sum of max minus min I count the subarrays of each element from its two borders, strict on one side, and use the negated list for the minima."

## Key terms

- **Postfix (Reverse Polish Notation):** writing each operator after its operands, so no brackets are needed.
- **Infix:** writing each operator between its operands, which needs brackets and precedence.
- **Precedence and associativity:** which operator binds more tightly, and which way equal operators group.
- **Monotonic stack:** a stack whose values only go one way from the bottom to the top.
- **Waiting:** an item that has not yet met the item that answers it.
- **Border:** the first lower bar or greater element on one side of an element.
- **Sentinel:** an extra item at the end that makes the last step work like all the others.

## Interview questions

### Evaluate a Reverse Polish Notation expression. {basic}

Push every number. For an operator pop the right operand, then the left operand, apply it and push the result. The answer is the one number left. Truncate division toward zero and do not search the list for operators. O(n).

### Convert infix to postfix. {tricky}

Letters go to the output. An opening bracket is pushed and a closing bracket pops to the output up to the opening one. For an operator, pop every operator on top, not an opening bracket, that has higher precedence or equal precedence when the new one groups to the left; then push it. At the end pop everything. O(n).

### Find the next greater element for each element. {basic}

A stack of positions that are waiting. For each value pop while the top is strictly smaller and give each popped position this value; then push this position. What is left gets minus 1. Each position is pushed once and popped at most once: O(n).

### Find the largest rectangle in a histogram. {tricky}

A stack of bars with going-up heights. When a bar is not higher than the top, pop the top: its right border is the current bar and its left border is the new top, so its area is its height times the current position minus the left border minus one. A last bar of height zero pops what is left. O(n).

### Find the largest rectangle of ones in a binary matrix. {scenario}

Keep a list of heights, one per column: add one for a one and reset to zero for a zero. After each row run the histogram algorithm on the heights and keep the best. O(rows * columns).

> [!cheat]
> - Postfix: push numbers; an operator pops the right operand first; truncate division.
> - Infix to postfix: letters out at once; pop the operators that bind at least as tightly; never an opening bracket; power groups to the right.
> - Next greater: waiting positions; pop what the new value beats, strictly; minus 1 for what is left.
> - Nearest smaller: pop while greater or equal; the top is the answer, read before the push.
> - Histogram: area at the pop, width i minus left minus one, a zero bar at the end; a matrix is a histogram for every row.
> - Sum of max minus min: count (i - left) * (right - i), strict on one side; the negated list gives the minima.

**Further reading:** Wikipedia, "Reverse Polish notation", "Shunting yard algorithm", "All nearest smaller values" and "Operator associativity"
