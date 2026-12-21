# Trees 2
*levels and views with a queue, columns, balance and sum trees, symmetry and building a tree from traversals*

> [!oneline] A queue gives a tree level by level, because the nodes in it at the start of a round are exactly one level. Reverse order, zigzag and the left and right views are that walk with a small change at the end of each level, and a column number carried in the queue gives the vertical order. Questions that need both sides before the node (balanced, sum tree) return a value up with a marker for failure. A symmetric tree is checked with a stack of pairs, and a tree is built from two traversals with the root from one list and the split from a table of positions in the inorder list. Every walk is O(n).

## Level order and its family

The task: list the values of a binary tree level by level, each level from left to right. Variants: the levels from the bottom up, a zigzag (every second level from right to left), the left view (the first node of each level) and the right view (the last).

The slow way walks the whole tree once for every depth: 500,501 looks for a tree of 999 nodes and 500 levels. A queue does it in one pass. Start with the root. Each round, read the size of the queue once: those nodes are exactly one level. Take that many off the front and put their children at the back.

```pseudo
function levels(root)                           // O(n)
    out = empty list
    queue = empty queue
    if root exists put root in queue
    while queue is not empty
        size = number of nodes in queue         // read once, before the round
        level = empty list
        repeat size times
            node = take from the front of queue
            append value of node to level
            if node has a left child put it at the back of queue
            if node has a right child put it at the back of queue
        append level to out
    return out

reverse level order = levels reversed           // the list of levels, not each level
zigzag              = levels, with every second level reversed (a flag that flips)
left view           = the first value of each level
right view          = the last value of each level
```

> [!worked] the tree 1, 2, 3, 4, 5, none, 6
> The levels are 1, then 2 3, then 4 5 6. Reversed: 4 5 6, 2 3, 1. Zigzag: 1, 3 2, 4 5 6. Left view 1 2 4. Right view 1 3 6.

> [!mistakes]
> - Reading the size of the queue while it is still growing.
> - Reversing the values inside each level for the reverse order.
> - Following only left or only right pointers for a view: the last node of a level can be in the left subtree.

## Vertical order

The task: list the values column by column, from the leftmost column to the rightmost. The root is in column 0, a left child is one column to the left and a right child one to the right. Inside a column the nodes are listed top to bottom, and left to right within a row.

The slow way walks the tree once for each column: 180,299 looks for 599 nodes in 301 columns. Instead put the column in the queue beside each node, add each node to the list of its column when it comes out, and read the columns from the smallest to the largest. A queue gives the rows in order, so no sorting is needed.

```pseudo
function vertical(root)                         // O(n)
    if root does not exist return empty list
    groups = empty dictionary of lists
    lo = 0, hi = 0
    queue = empty queue
    put (root, 0) in queue
    while queue is not empty
        (node, col) = take from the front of queue
        append value of node to groups[col]
        lo = smaller of lo and col, hi = larger of hi and col
        if node has a left child put (left, col - 1) in queue
        if node has a right child put (right, col + 1) in queue
    return groups[lo], groups[lo + 1], ... groups[hi]
```

> [!worked] the tree 1, 2, 3, 4, 5, none, 6
> Columns: 4 in minus 2, 2 in minus 1, 1 and 5 in 0, 3 in 1, 6 in 2. The answer is 4, 2, then 1 5, then 3, then 6.

> [!mistakes]
> - A depth-first walk: the rows of a column come out in the wrong order.
> - Sorting the values of a column.

## Balanced and sum tree

The task: a tree is balanced when at every node the heights of its two sides differ by at most 1. A tree is a sum tree when every non-leaf node has a value equal to the sum of all the values in its left subtree plus all those in its right subtree.

The slow way asks again at every node, walking each subtree for its height or sum: 90,114 and 86,018 looks on a full tree of 12 levels. A node can be judged only after its two sides, so use the postorder order and return what the parent needs anyway: the height, or the sum of the whole subtree. Use a marker for "wrong below": minus 1 for a height, none for a sum, because 0 is a real height and a real sum.

```pseudo
function balanced(root)                         // O(n)
    return height_or_failure(root) is not minus 1

function height_or_failure(n)
    if n does not exist return 0
    a = height_or_failure(left of n)
    b = height_or_failure(right of n)
    if a is minus 1 or b is minus 1 or |a - b| is more than 1 return minus 1
    return 1 + larger of a and b

function sum_tree(root)                         // O(n)
    return subtree_sum_or_failure(root) is not none

function subtree_sum_or_failure(n)
    if n does not exist return 0
    if n has no children return value of n
    a = subtree_sum_or_failure(left of n)
    b = subtree_sum_or_failure(right of n)
    if a is none or b is none or value of n is not a + b return none
    return value of n + a + b
```

> [!worked] 26, 10, 3, 4, 6, none, 3
> The leaves return 4, 6 and 3. The node 10 has 4 + 6 = 10, so it returns 20. The node 3 has the sum 3 on its right and nothing on its left, so it returns 6. The root has 20 + 6 = 26: a sum tree.

> [!mistakes]
> - Checking only the root for balance.
> - Using 0 as the marker.
> - Comparing a node with the values of its two children instead of the sums of its two subtrees.

## Symmetric binary tree

The task: check that the left subtree is the mirror image of the right subtree, with the same values and the same shape.

The slow way builds the mirror of the right subtree and compares it with the left one, copying half of the tree. Instead walk both sides together with a stack of pairs. Two nodes are mirrors when they have the same value, and the left child of one mirrors the right child of the other, and the other way round.

```pseudo
function symmetric(root)                        // O(n)
    stack = empty
    if root exists push (left of root, right of root) on stack
    while stack is not empty
        (a, b) = pop from stack
        if a and b are both missing continue
        if only one is missing or value of a is not value of b return false
        push (left of a, right of b) on stack
        push (right of a, left of b) on stack
    return true
```

> [!worked] 1, 2, 2, 3, 4, 4, 3
> The pair of the two 2s matches. Then the pairs (3, 3) and (4, 4) are compared: the outer 3s and the inner 4s. All match, so the tree is symmetric.

> [!mistakes]
> - Pushing the left child with the left child, which checks equality, not mirror.
> - Skipping a pair that has a missing node: one missing is a failure.

## Building a tree from two traversals

The task: build a binary tree from its preorder and inorder lists (or its inorder and postorder lists), with distinct values.

The first preorder value is the root, and its position in the inorder list splits the left side from the right side. The slow way searches the inorder list for each root and cuts the lists: 125,250 positions scanned for a path of 500 nodes. Instead keep a dictionary from value to inorder position, walk down the preorder list with one counter, and build the left side first, because the preorder is node, left side, right side. With the postorder the root is the last value, the list is read from the end, and the right side is built first.

```pseudo
function build_from_pre_in(pre, in)             // O(n)
    where = dictionary from each value of in to its position
    pos = 0
    function go(lo, hi)
        if lo is more than hi return none
        node = new node with value pre[pos]
        pos = pos + 1
        k = where[value of node]
        left of node = go(lo, k - 1)            // the left side first
        right of node = go(k + 1, hi)
        return node
    return go(0, length of in - 1)

function build_from_in_post(in, post)           // O(n)
    where = dictionary from each value of in to its position
    pos = length of post - 1
    function go(lo, hi)
        if lo is more than hi return none
        node = new node with value post[pos]
        pos = pos - 1
        k = where[value of node]
        right of node = go(k + 1, hi)           // the right side first
        left of node = go(lo, k - 1)
        return node
    return go(0, length of in - 1)
```

> [!worked] pre 1 2 4 5 3 6, in 4 2 5 1 3 6
> The root is 1, at position 3 of the inorder, so 4 2 5 is the left side and 3 6 the right. The next preorder value 2 is the root of the left side, with 4 on its left and 5 on its right. Then 3 is the root of the right side, and 6 is its right child.

> [!mistakes]
> - Building the right side before the left side from a preorder (or the left before the right from a postorder).
> - Searching the inorder list for every root, and cutting lists instead of using index ranges.
> - Swapping the order of the two lists in the call.

## Which tool?

| The problem says | Use | It costs |
|---|---|---|
| level by level, a view, zigzag | a queue, one level per round | O(n) |
| the nodes by column | the column in the queue beside the node | O(n) |
| a check for every node that needs both sides | return the height or sum up, with a marker | O(n) |
| a mirror or a comparison of two trees | a stack of pairs | O(n) |
| a tree from two traversals | the root from one list, the split from the inorder table | O(n) |

## A recipe

1. **Say what comes out together**: a level, a column, a pair, a subtree.
2. **Pick the container**: a queue for levels and columns, a stack for pairs and the depth-first orders.
3. **Read the size of a level once**, before the round.
4. **Decide what a node hands up**, and a marker that cannot be a real answer.
5. **Decide the order of two recursive calls** by the order of the list being consumed.
6. **Check the empty tree, a path to each side and a tree whose answer is on the other side.**
7. **Check against the slow way** on many small random trees.

```mermaid
flowchart TD
  Q["A question about a tree"] --> W{"What is asked?"}
  W -->|"the nodes by level,<br>column or side"| QU["A queue, one level<br>per round"]
  W -->|"a property of every node"| PO["Postorder: return the height<br>or the sum up, -1 for wrong"]
  W -->|"mirror of itself"| PA["A stack of pairs:<br>outer with outer, inner with inner"]
  W -->|"build from two lists"| BU["Root from one list,<br>split from the inorder table"]
  QU --> C{"What changes at the end<br>of a level?"}
  C -->|"nothing"| L["Level order"]
  C -->|"list turned round"| R["Reverse or zigzag"]
  C -->|"first or last kept"| V["Left or right view"]
  C -->|"column number kept"| VE["Vertical order"]
  L --> D["Check the empty tree<br>and a path to each side"]
  R --> D
  V --> D
  VE --> D
  PO --> D
  PA --> D
  BU --> D
```
Figure: Choosing a walk for a tree question.

> [!model] Stand to the right of a tree whose left branch goes down four levels and whose right branch stops at the second level. On each level you see the node nearest to you. On the first two levels it is on the right, but on the third and fourth levels there is nothing on the right, so you see the nodes of the left branch: the last node of each level, wherever it is.

> [!say] "A queue gives a tree level by level: at the start of a round the queue holds exactly one level, so I read its size once and take that many nodes while their children line up behind. Reverse order, zigzag and the left and right views are the same walk with a small change at the end of each level. For vertical order I carry a column number in the queue and group in a dictionary; the queue keeps the rows in order. For balanced and sum tree I return the height or the sum from each node, with minus one or none as the marker for wrong below, instead of asking again at every node. For symmetric I walk both sides together with a stack of pairs, pushing outer with outer and inner with inner. For building a tree from two traversals the root comes from one list and its position in a table of the inorder list splits the sides, building the left side first from a preorder and the right side first from a postorder. All of it is O(n)."

## Key terms

- **Level:** all the nodes at the same depth.
- **Queue:** items taken out in the order they were put in.
- **View:** the first or the last node of each level.
- **Column:** the horizontal position of a node: the root is 0, a left child is one less, a right child one more.
- **Height-balanced:** at every node the heights of the two sides differ by at most 1.
- **Sum tree:** every non-leaf value is the sum of all the values in its two subtrees.
- **Mirror image:** the tree with the left and right child swapped at every node.
- **Marker value:** a value that cannot be a real answer, used to pass failure up.

## Interview questions

### Print a binary tree level by level. {basic}

Put the root in a queue. While the queue is not empty read its size, take off that many nodes, and put their children at the back. The size is read once, before the round. O(n) time and O(width) memory.

### Give the right side view of a binary tree. {basic}

The same walk: at the start of each level the last node of the queue is the one you see from the right. It can be in the left subtree, so do not follow only right pointers.

### Check that a binary tree is balanced. {tricky}

Return the height from each node, and minus one when the node or anything below it is not balanced. For the answers a and b of the two sides, return minus one if either is minus one or they differ by more than one, otherwise one plus the larger. One visit to each node.

### Check that a binary tree is symmetric. {tricky}

Walk the two sides together with a stack of pairs: both missing is fine, one missing or different values is not, then push the left child of one with the right child of the other, and the other two. No copy is needed.

### Build a binary tree from its preorder and inorder traversals. {scenario}

The first preorder value is the root, and its position in the inorder list splits the sides. Keep a dictionary of inorder positions, walk down the preorder list with one counter, and build the left side first. For a postorder the root is the last value and the right side is built first. O(n).

> [!cheat]
> - Levels: a queue; read its size once; take that many.
> - Reverse: reverse the list of levels. Zigzag: a flag per level. Views: first or last of each level.
> - Vertical: the column goes in the queue; the queue keeps the rows in order.
> - Balanced and sum tree: return the height or sum up; minus one or none for wrong below.
> - Symmetric: a stack of pairs, outer with outer and inner with inner.
> - Build: the root from one list, the split from the inorder table; preorder builds left first, postorder right first.

**Further reading:** Wikipedia, "Breadth-first search", "Tree traversal", "Queue (abstract data type)" and "Self-balancing binary search tree"
