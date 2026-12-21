# Stacks 1
*balanced brackets, cancelling equal neighbours, simplifying a path, the most frequent value and sorting a stack*

> [!oneline] A stack gives back the last value put in, and only the top can be seen. Use one when the newest unfinished thing is the first to be finished: a bracket still open, a directory you are inside, a character that the next one may cancel. Compare the new item with the top, push or pop, and look at the empty stack at the start and at the end. A design problem keeps one more fact beside the stack so that one question costs O(1).

## Balanced brackets: the one that is still open

The task: the string holds only round, square and curly brackets. It is balanced when every opening bracket is closed by the same kind, in the right order: the last one opened is the first one closed.

The slow way deletes every pair "()", "[]" and "{}" it can see, again and again, until nothing changes. A string such as ((((...)))) loses only the middle pair in each pass: for 10,000 characters that is 5,001 passes and 25,005,000 characters read.

Read the string once. An opening bracket is pushed. A closing bracket must close the one opened last, the top: if the stack is empty, or the top is another kind, the string is not balanced; otherwise pop. At the end the stack must be empty, because a bracket that was never closed is a failure too. The same string is read in 10,000 steps.

```pseudo
function is_balanced(text)                      // one pass, O(n) memory
    opener = a table: ")" is "(", "]" is "[", "}" is "{"
    stack = empty
    for each character ch in text
        if ch is a closing bracket
            if stack is empty return false
            top = pop from stack
            if top is not opener[ch] return false
        else
            push ch on stack
    return stack is empty
```

> [!worked] "([)]" and "{[()]}"
> "([)]": push "(", push "[", then ")" has to close the top, "[", which is another kind: not balanced. "{[()]}": push "{", "[", "(", then ")" pops "(", "]" pops "[", "}" pops "{": the stack is empty, balanced.

> [!mistakes]
> - Returning true when no closer was wrong: "((" is not balanced.
> - Popping from an empty stack on a closer.
> - Counting each kind of bracket: "([)]" has equal counts.
> - Not stopping at the first wrong closer.

## Cancelling equal neighbours

The task: delete two equal characters that sit next to each other, again and again, until there are none, and return what is left. A deleted pair can make two characters meet that were not neighbours.

The slow way scans and skips pairs, then scans again until a scan deletes nothing. A string like "abcd...dcba" has only the middle pair to find in each pass: 4,000 characters take 2,001 passes and 4,002,000 characters read.

Keep the characters that are not deleted yet on a stack. The top is the last one still there, so when the next character equals it they are two neighbours (everything between them is gone): pop both. Otherwise push. A deleted pair makes the new top meet the next character, which is the case that is looked at next, so one pass is enough.

```pseudo
function remove_pairs(text)                     // one pass, O(n)
    stack = empty
    for each character ch in text
        if stack is not empty and top of stack is ch
            pop from stack
        else
            push ch on stack
    return the stack joined into a string
```

> [!worked] "abbaca"
> Push "a". Push "b". The next "b" equals the top: pop, and the stack is "a". The next "a" equals the top: pop, and the stack is empty. Push "c", push "a". The answer is "ca".

> [!mistakes]
> - Comparing with the character before in the original string, not the top of the stack.
> - Building the answer with + on a string.
> - Scanning again and again: O(n squared).

## Simplifying a directory path

The task: turn an absolute path into its canonical form: one "/" between names, no "." and no "..", no "/" at the end; the parent of the root is the root.

The slow way splits on "/", drops empty names and ".", then repeatedly finds the first ".." and deletes it with the name before it. Each ".." is found by a new search from the front: 3,000 names followed by 3,000 ".." take 4,504,500 looks.

The names are the directories you are inside, and ".." takes back the last one: a stack. Push a name, pop on "..", and do nothing for "." and empty names. At the root the stack is empty, so ".." does nothing. The answer is "/" followed by the stack joined with "/", and the empty stack gives "/".

```pseudo
function simplify_path(path)                    // O(n)
    stack = empty
    for each part in path split on "/"
        if part is ".."
            if stack is not empty pop from stack
        else if part is not "" and part is not "."
            push part on stack
    return "/" followed by the stack joined with "/"
```

> [!worked] "/a/./b/../../c/"
> Parts: "", "a", ".", "b", "..", "..", "c", "". Push a. "." changes nothing. Push b. ".." pops b. ".." pops a. Push c. The stack is c: "/c".

> [!mistakes]
> - Popping on ".." at the root.
> - Treating "..." or ".hidden" as special.
> - Returning "" for the root.
> - Leaving a "/" at the end.

## The Maximum Frequency stack

The task: push puts a value on the stack, and pop removes the value that occurs most often in the stack; among equals, the one closest to the top.

The slow way keeps one list, counts every value on each pop, and walks down from the top for the first value with the highest count: 2,000 pushes and 2,000 pops look at 2,188,356 items.

A value pushed for the third time belongs to the group of values that reached count 3. Keep, for every count, a stack of the values that reached it, in order. The most frequent values are in the group with the highest count and the last pushed is on top of it, so pop is the top of the top group. A value is in several groups, one for each count it has reached.

```pseudo
class FreqStack
    freq = empty dictionary from value to count
    group = empty dictionary from count to a stack of values
    top = 0                                     // the highest count in use

    function push(x)
        f = freq[x] + 1 (0 if x is not there)
        freq[x] = f
        push x on group[f]
        if f > top then top = f

    function pop()
        x = pop from group[top]
        freq[x] = freq[x] - 1
        if group[top] is empty then top = top - 1
        return x
```

> [!worked] push 5, 7, 5, 7, 4, 5
> Group 1: 5, 7, 4. Group 2: 5, 7. Group 3: 5. top is 3. Pop gives 5 (group 3, now empty, so top is 2). Pop takes the top of group 2, 7. Then 5, then group 2 is empty so top is 1, and group 1 gives 4, 7, 5 from the top.

> [!mistakes]
> - Removing the value from every group on a pop.
> - Not lowering top when a group becomes empty.
> - Breaking ties by the oldest value.

## Sorting a stack with one more stack

The task: the stack hides its items (push, pop, peek, is-empty only). Using one more stack and no other structure, return a stack with the same values and the smallest on top.

Pouring out into a list, sorting and pouring back is the quick way to the answer, but a list is not allowed. Keep the second stack sorted at all times. Take the top value v of the given stack. The values on the second stack that are smaller than v belong above v, so move them back to the given stack, push v, and carry on: the moved values are taken again later, each to its own place.

```pseudo
function sort_stack(stack)                      // O(n squared) moves, O(n) memory
    other = empty stack
    while stack is not empty
        v = pop from stack
        while other is not empty and top of other < v
            push (pop from other) on stack
        push v on other
    return other
```

> [!worked] the stack 3, 1, 4, 1, 5 with 5 on top
> Take 5: other is 5. Take 1: the top of other, 5, is not smaller: other is 5, 1. Take 4: move 1 back, push 4: other is 5, 4. Take 1 (moved back): other is 5, 4, 1. Take 1: other is 5, 4, 1, 1. Take 3: move 1 and 1 back, push 3, take both 1s again: other is 5, 4, 3, 1, 1. Pops give 1, 1, 3, 4, 5.

> [!mistakes]
> - Returning the given stack, which is empty at the end.
> - Moving back the larger values instead of the smaller ones: the order is reversed.
> - Using a list or a sort function.

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| the last one opened is the first one closed | a stack of what is open | O(n), one pass |
| a new item may cancel the one before it | compare with the top, pop or push | O(n), one pass |
| go in, and come back out | push to go in, pop to come back | O(1) per step |
| the most or least of the stack in O(1) | one more fact beside the stack | O(1) per operation |
| order a stack with only the top | a second stack kept sorted | O(n squared) moves |
| a process that nests | a stack, or recursion | O(depth) memory |

## A recipe

1. **Say what is open**: the thing that has started and not finished.
2. **Push when something starts, pop when something finishes**, and compare with the top before you pop.
3. **Look at the empty stack first**: a closer with nothing open, ".." at the root.
4. **Look at the stack at the end**: anything left was never finished.
5. **Keep the extra fact beside the stack** so that one question costs O(1).
6. **Build the answer in a list** and join once.
7. **Check against the slow way** on many small random inputs.

```mermaid
flowchart TD
  Q["Something is started<br>and finished later"] --> W{"What finishes first?"}
  W -->|"the one started last"| S["Use a stack:<br>push on start, pop on finish"]
  W -->|"the one started first"| F["Not a stack:<br>a queue"]
  S --> T{"What does a new item<br>do to the top?"}
  T -->|"closes it"| C["Compare with the top,<br>then pop"]
  T -->|"may cancel it"| X["Pop if equal,<br>otherwise push"]
  T -->|"needs more than the top"| M["Keep one more fact<br>beside the stack"]
  C --> E["Check the empty stack<br>at the start and at the end"]
  X --> E
  M --> E
```
Figure: Choosing what to do with the top of a stack.

> [!model] You open the pages A, B and C, press Back twice, and open D. The history is a stack: Back pops the page you are on, and opening a page pushes it. After A, B, C and two Backs the history is A; opening D makes it A, D. Back goes to A, and B and C are gone for good.

> [!say] "A stack gives back the last thing put in, so I use one when the newest unfinished thing is the first to be finished. For brackets I push every opener, and a closer must match the top; the stack must be empty at the end. To cancel equal neighbours I compare with the top and pop or push, which handles a pair that makes a new pair in one pass. For a path I push names and pop on two dots, which does nothing at the root. For a stack that pops the most frequent value I keep a stack of values for each count and the highest count, so everything is O(1). To sort a stack I keep a second stack sorted and move back what is in the way, which is O(n squared). I check the empty stack at both ends, and the slow way on small inputs."

## Key terms

- **Stack:** a collection that gives back the last value put in, by push and pop.
- **Top:** the value pushed last and not popped; the only one that can be seen.
- **Push and pop:** adding a value on top, and removing the top.
- **Balanced:** every opening bracket is closed by the same kind, in the right order, and none is left open.
- **Canonical path:** the simplest path with the same meaning.
- **Call stack:** the stack of the function calls that have started and not finished.
- **Invariant:** something that is true before and after every step.

## Interview questions

### Check that a string of brackets is balanced. {basic}

Push every opening bracket. For a closing bracket, if the stack is empty or its top is not the matching opener, the string is not balanced; otherwise pop. At the end the stack must be empty. O(n) time and memory, one pass.

### Remove adjacent duplicate characters, again and again. {basic}

Keep the characters that are not deleted on a stack. If the next character equals the top, pop; otherwise push. A deleted pair makes the new top meet the next character, so one pass is enough, where scanning again and again can take O(n squared).

### Simplify a Unix path. {basic}

Split on the slash. Skip empty names and a single dot, pop on two dots (nothing to pop at the root), and push anything else. The answer is a slash and the stack joined with slashes. O(n).

### Design a stack that pops the most frequent element. {tricky}

A dictionary from value to count, a dictionary from a count to a stack of the values that reached it, and the highest count. Push raises a count and pushes on its group; pop takes the top of the highest group, lowers the count, and lowers the highest count if the group is empty. O(1) each.

### Sort a stack using only another stack. {scenario}

Keep the second stack sorted. Pop a value from the first, move back every value on the second that is smaller, then push the value. O(n squared) time, O(n) memory, and no list or recursion.

> [!cheat]
> - Brackets: push openers; the top must match a closer; the stack is empty at the end.
> - Cancelling: equal to the top, pop; otherwise push.
> - Path: push names, pop on two dots, nothing at the root; the empty stack is the root.
> - Max frequency: a stack for each count and the highest count.
> - Sort: a second stack kept sorted; move back the smaller values.
> - Check the empty stack at both ends.

**Further reading:** Wikipedia, "Stack (abstract data type)", "Call stack" and "Path (computing)"
