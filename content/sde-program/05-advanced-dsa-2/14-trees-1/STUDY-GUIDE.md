# Trees 1
*binary trees, counting and height, and preorder, inorder and postorder without recursion*

> [!oneline] A binary tree is a node with a left and a right child, each a tree or missing. Counting, summing, the largest value and the height all visit every node once, in any order, and a stack of your own does it without the limit of recursion. The three orders differ only in when the node is written: before its sides (preorder), between them (inorder) or after them (postorder). Each node is pushed once and popped once, so every walk is O(n). Check the empty tree and a path to each side.

## Counting, summing, the largest value and the height

The task: given the root of a binary tree, return the number of nodes, the sum of the values, the largest value, or the height. The height counts edges here: one node has height 0 and the empty tree minus 1.

The recursive way is short: the answer for an empty tree is a fixed value, and for a node it is built from the answers of its two sides. For a tree of 6 nodes the count makes 13 calls, one for each node and one for each missing child. But the calls that are open wait on the call stack, as many as the tree is tall, and a path of 3,000 nodes needs 3,000 open calls where Python allows about 1,000.

Count, sum and largest value do not depend on the order, only on visiting every node once. Keep a stack of the nodes that are not visited: pop one, use it, push its children that exist. For the height keep each node with its depth, the root at 0 and a child at its parent's depth plus 1, and keep the largest depth.

```pseudo
function summary(root)                          // one pass, O(n)
    count = 0, total = 0, best = value of root
    stack = empty
    if root exists push root on stack
    while stack is not empty
        node = pop from stack
        count = count + 1
        total = total + value of node
        best = larger of best and value of node
        if node has a right child push it on stack
        if node has a left child push it on stack

function height(root)                           // edges; the empty tree gives minus 1
    if root does not exist return minus 1
    best = 0
    stack = empty
    push (root, 0) on stack
    while stack is not empty
        (node, depth) = pop from stack
        best = larger of best and depth
        if node has a left child push (left, depth + 1) on stack
        if node has a right child push (right, depth + 1) on stack
    return best
```

> [!worked] the tree 1, 2, 3, 4, 5, none, 6
> Node 1 has the children 2 and 3, node 2 has 4 and 5, and node 3 has only the right child 6. Count 6, sum 21, largest 6. The longest paths have 2 edges, so the height is 2 (and 3 counted in nodes).

> [!mistakes]
> - Counting edges when the statement counts nodes, or the other way round.
> - Pushing a missing child and reading its left child.
> - Testing the value of a child (which can be 0) instead of the child itself.
> - Starting the largest value at 0 when all the values can be negative.

## Preorder: the node first

The task: return the values in the order node, left side, right side.

The recursion writes the value and then visits the left side and the right side. With a stack, take a node off, write it, and push its two children so that the left one comes off first: the stack gives out the last item pushed first, so push the right child and then the left child.

```pseudo
function preorder(root)                         // O(n)
    out = empty list
    stack = empty
    if root exists push root on stack
    while stack is not empty
        node = pop from stack
        append value of node to out
        if node has a right child push it on stack      // the right child goes first
        if node has a left child push it on stack
    return out
```

> [!worked] the tree 1, 2, 3, 4, 5, none, 6
> Pop 1 and push 3 and 2. Pop 2 and push 5 and 4. Pop 4, pop 5, pop 3 and push 6, pop 6. The order is 1 2 4 5 3 6.

> [!mistakes]
> - Pushing the left child first, which gives node, right side, left side.
> - Pushing missing children.

## Inorder: the node between its sides

The task: return the values in the order left side, node, right side. In a search tree this is the sorted order.

A node is written after its whole left side, so on the way down every node has to wait. Go down to the left as far as possible, pushing each node. When there is no more left, pop the node on top, write it, and turn to its right child, where the same thing starts again. The loop goes on while there is a node to go down from or a node waiting. On a path to the left the stack holds every node at once; on a path to the right it holds one.

```pseudo
function inorder(root)                          // O(n)
    out = empty list
    stack = empty
    cur = root
    while cur exists or stack is not empty
        while cur exists
            push cur on stack
            cur = left child of cur
        cur = pop from stack
        append value of cur to out
        cur = right child of cur
    return out
```

> [!worked] the tree 2 with the children 1 and 3
> Push 2, push 1. Pop 1 and write it; it has no right child. Pop 2 and write it; turn to 3, push 3, pop and write it. The order is 1 2 3 and the stack held at most 2 nodes.

> [!mistakes]
> - Writing the node when it is pushed, which is preorder.
> - Ending the loop when the current node is missing while nodes still wait.
> - Forgetting to turn to the right child after the pop.

## Postorder: the node last

The task: return the values in the order left side, right side, node. This is the order for anything that builds an answer from the answers of both sides.

Read backwards, postorder is node, right side, left side: preorder with the two children swapped. So run the preorder loop with the left child pushed first, and reverse the list at the end. To avoid the reverse, keep one stack and a marker for the node finished last: if the node on top has a right child that is not the marker, go to it; otherwise the node is finished, pop it, write it and make it the marker.

```pseudo
function postorder(root)                        // O(n), by reversing
    out = empty list
    stack = empty
    if root exists push root on stack
    while stack is not empty
        node = pop from stack
        append value of node to out
        if node has a left child push it on stack       // the left child goes first
        if node has a right child push it on stack
    return out reversed

function postorder_one_stack(root)              // O(n), one stack and a marker
    out = empty list
    stack = empty
    cur = root
    last = none
    while cur exists or stack is not empty
        while cur exists
            push cur on stack
            cur = left child of cur
        top = last item of stack
        if top has a right child and that child is not last
            cur = right child of top
        else
            pop from stack
            append value of top to out
            last = top
    return out
```

> [!worked] the tree 1, 2, 3, 4, 5, none, 6
> Node, right side, left side is 1 3 6 2 5 4. Reversed it is 4 5 2 6 3 1, which is the postorder.

> [!mistakes]
> - Pushing the children in the preorder way and forgetting to reverse.
> - In the one-stack version, going to the same right child again and again because the marker is missing.

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| count, sum or largest value | any walk that visits each node once, with a stack | O(n) |
| the height or depth | a stack of nodes with their depths | O(n) |
| node, then its sides | preorder: push the right child, then the left | O(n) |
| left side, node, right side | inorder: go left pushing, pop, turn right | O(n) |
| the sides before the node | postorder: swapped preorder reversed, or a marker | O(n) |
| a tree that can be a long path | a stack of your own, not recursion | O(n) |

## A recipe

1. **Say what you do at a node** and **in which order the nodes must come**.
2. **Answer the empty tree first**: 0, minus 1 for a height in edges, or none.
3. **Choose recursion or your own stack** by the depth the tests can reach.
4. **Push only children that exist.**
5. **Keep what travels with a node** (its depth) beside it on the stack.
6. **Start a maximum from a value of the tree**, not from 0.
7. **Check against the recursive version** on small random trees, and on a path to each side.

```mermaid
flowchart TD
  Q["A question about a tree"] --> W{"What is asked?"}
  W -->|"one number: count, sum,<br>largest"| A["Visit each node once<br>with a stack"]
  W -->|"the height or depth"| H["Stack of node and depth,<br>keep the largest"]
  W -->|"the nodes in an order"| O{"Which order?"}
  O -->|"node first"| P["Preorder:<br>push right, then left"]
  O -->|"node between its sides"| I["Inorder:<br>go left pushing, pop, turn right"]
  O -->|"node last"| S["Postorder:<br>swap, collect, reverse"]
  A --> D["Check the empty tree<br>and a path to each side"]
  H --> D
  P --> D
  I --> D
  S --> D
```
Figure: Choosing a walk for a tree question.

> [!model] A tree of six people: a grandparent with two children, the first child with two children, the second with only a right child. Walk round the tree and write each person the last time you pass, after both of their sides: that is the postorder, 4 5 2 6 3 1.

> [!say] "A binary tree is a node and two smaller trees, so a recursion fits it, but the recursion goes as deep as the tree is tall, and a tree can be a path of any length. So I keep my own stack of the nodes that are not finished. For a count, a sum or a largest value I pop a node, use it and push its children, in O(n). For the height I keep the depth beside each node and say first whether the height counts edges or nodes. Preorder pushes the right child first so the left comes off first. Inorder goes left pushing every node, then pops, writes and turns right. Postorder is preorder with the children swapped, reversed, or one stack with a marker for the node just finished."

## Key terms

- **Binary tree:** a node with a value and at most two children, a left and a right, each of them a tree.
- **Root, leaf, subtree:** the top node, a node without children, and a node with everything below it.
- **Depth and height:** edges from the root to a node, and edges on the longest path from the root down to a leaf.
- **Traversal:** a walk that visits every node once, in an order.
- **Preorder, inorder, postorder:** the node before, between or after its two sides.
- **Call stack:** the stack of open calls that a recursion keeps.

## Interview questions

### Do a preorder traversal without recursion. {basic}

Push the root. While the stack is not empty pop a node, write it, and push its right child and then its left child, when they exist. The left child is on top, so it is taken first. O(n).

### Do an inorder traversal without recursion. {tricky}

Keep a current node and a stack. While there is a current node or the stack is not empty, go left from the current node pushing each node; then pop one, write it, and make its right child the current node. O(n) time and O(height) memory.

### Do a postorder traversal without recursion. {tricky}

Run preorder with the two children swapped, which writes node, right side, left side, and reverse the list. Or keep one stack and a marker: go to the right child of the top node if it exists and is not the marker; otherwise pop the node, write it and make it the marker.

### Find the height of a binary tree without recursion. {scenario}

Push each node with its depth, the root at 0 and each child at its parent's depth plus 1, and keep the largest depth. Say first whether the height counts edges or nodes and what the empty tree gives.

> [!cheat]
> - Count, sum, largest: a stack; pop, use, push the children that exist.
> - Height: node with depth on the stack; edges or nodes; empty tree minus 1 in edges.
> - Preorder: pop, write, push right then left.
> - Inorder: go left pushing; pop, write, turn right; loop while cur or stack.
> - Postorder: swap the children, collect, reverse; or one stack and a marker.
> - Recursion stops near 1,000 calls in Python: a path of 3,000 nodes needs your own stack.

**Further reading:** Wikipedia, "Binary tree", "Tree traversal", "Tree (abstract data type)" and "Call stack"
