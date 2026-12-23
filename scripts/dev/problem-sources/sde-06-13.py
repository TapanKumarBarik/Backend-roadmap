# Day 75. Build with scripts/dev/code-problem-builder.py.
PROBLEMS = [
    P(
        slug='nqueens',
        title='NQueens',
        topic='graphs-and-backtracking',
        module='sde-program/06-advanced-dsa-3/13-backtracking-2/README.md',
        difficulty='advanced',
        description='Return all placements of N queens on an N x N board with no two attacking each other.',
        statement=r'''Write `queens(n)`. Return all safe placements of n queens on an n by n board as a list of boards. Each board is a list of n strings with Q for a queen and . for an empty cell. Order solutions by their tuples of column positions, smallest first. 1 ≤ n ≤ 8.

**Examples**

```python
len(queens(4))  # 2
len(queens(1))  # 1
```''',
        starter=r'''def queens(n):
    ...''',
        tests=r'''assert queens(4) == [['.Q..', '...Q', 'Q...', '..Q.'], ['..Q.', 'Q...', '...Q', '.Q..']]
assert queens(1) == [['Q']]
assert queens(2) == []
assert queens(3) == []
assert len(queens(5)) == 10
assert len(queens(6)) == 4''',
        solution=r'''def queens(n):
    cols, down, up = set(), set(), set()
    out, board = [], []
    def place(r):
        if r == n:
            out.append(board[:])
            return
        for c in range(n):
            if c in cols or r-c in down or r+c in up:
                continue
            cols.add(c)
            down.add(r-c)
            up.add(r+c)
            board.append('.'*c + 'Q' + '.'*(n-c-1))
            place(r+1)
            board.pop()
            cols.remove(c)
            down.remove(r-c)
            up.remove(r+c)
    place(0)
    return out''',
        hints=['Place one queen per row.', 'Columns, row−column and row+column identify the three attack sets.', 'Restore every occupied line on return.'],
        explanation='Ascending column order produces the requested order. Every legal board has one choice per row. The sets reject exactly the attacking positions. At most n! full column permutations and O(n) column checks per partial placement, plus O(n²) per emitted board.',
    ),
    P(
        slug='sudoku',
        title='Sudoku',
        topic='graphs-and-backtracking',
        module='sde-program/06-advanced-dsa-3/13-backtracking-2/README.md',
        difficulty='intermediate',
        description='Solve a Sudoku puzzle by filling the empty cells (backtracking).',
        statement=r'''Write `solve_sudoku(rows)`. Return the completed 9 by 9 Sudoku as nine strings. Input is a list of nine strings containing digits 1 through 9 and dots for blanks. Each row, column and 3 by 3 box must contain every digit exactly once. Return [] for contradictory givens or no completion. If multiple answers exist choose the lexicographically smallest list. At most 55 blanks.

**Examples**

```python
puzzle = ['53..7....',
 '6..195...',
 '.98....6.',
 '8...6...3',
 '4..8.3..1',
 '7...2...6',
 '.6....28.',
 '...419..5',
 '....8..79']
solve_sudoku(puzzle)[0]  # '534678912'
```''',
        starter=r'''def solve_sudoku(rows):
    ...''',
        tests=r'''assert solve_sudoku(['53..7....',
 '6..195...',
 '.98....6.',
 '8...6...3',
 '4..8.3..1',
 '7...2...6',
 '.6....28.',
 '...419..5',
 '....8..79']) == ['534678912', '672195348', '198342567', '859761423', '426853791', '713924856', '961537284', '287419635', '345286179']
assert solve_sudoku(['534678912',
 '672195348',
 '198342567',
 '859761423',
 '426853791',
 '713924856',
 '961537284',
 '287419635',
 '345286179']) == ['534678912', '672195348', '198342567', '859761423', '426853791', '713924856', '961537284', '287419635', '345286179']
assert solve_sudoku(['.34678912',
 '672195348',
 '198342567',
 '859761423',
 '426853791',
 '713924856',
 '961537284',
 '287419635',
 '345286179']) == ['534678912', '672195348', '198342567', '859761423', '426853791', '713924856', '961537284', '287419635', '345286179']
assert solve_sudoku(['554678912',
 '672195348',
 '198342567',
 '859761423',
 '426853791',
 '713924856',
 '961537284',
 '287419635',
 '345286179']) == []
assert solve_sudoku(['5346789..',
 '67..95348',
 '.9834.567',
 '85976.4.3',
 '4.685379.',
 '7.39.4856',
 '96.537.84',
 '.874.9635',
 '345.86.79']) == ['534678912', '672195348', '198342567', '859761423', '426853791', '713924856', '961537284', '287419635', '345286179']
assert solve_sudoku(['531.7....',
 '6..195...',
 '.98....6.',
 '8...6...3',
 '4..8.3..1',
 '7...2...6',
 '.6....28.',
 '...419..5',
 '....8..79']) == []
assert solve_sudoku(['...678912',
 '672195348',
 '198342567',
 '859761423',
 '426853791',
 '713924856',
 '961537284',
 '287419635',
 '345286179']) == ['534678912', '672195348', '198342567', '859761423', '426853791', '713924856', '961537284', '287419635', '345286179']''',
        solution=r'''def solve_sudoku(rows):
    board = [list(row) for row in rows]
    line, col, box = [[set() for _ in range(9)] for _ in range(3)]
    empty = []
    for r in range(9):
        for c in range(9):
            d = board[r][c]
            b = r//3*3 + c//3
            if d == '.':
                empty.append((r,c,b))
                continue
            if d in line[r] or d in col[c] or d in box[b]:
                return []
            for group in (line[r], col[c], box[b]):
                group.add(d)
    def fill(i):
        if i == len(empty):
            return True
        r,c,b = empty[i]
        groups = (line[r], col[c], box[b])
        for d in '123456789':
            if any(d in group for group in groups):
                continue
            for group in groups:
                group.add(d)
            board[r][c] = d
            if fill(i+1):
                return True
            board[r][c] = '.'
            for group in groups:
                group.remove(d)
        return False
    return [''.join(row) for row in board] if fill(0) else []''',
        hints=['Validate givens before starting.', 'Choose the earliest empty cell and try digits in order.', 'Undo the row, column and box reservations after failure.'],
        explanation='Row-major order and ascending digits make the first successful completion lexicographically smallest. Candidate sets encode the exact constraints. For B blanks an upper bound is O(9^B) search nodes and O(B) call depth beyond the fixed board.',
    ),
    P(
        slug='rat-in-a-maze',
        title='Rat In a Maze',
        topic='graphs-and-backtracking',
        module='sde-program/06-advanced-dsa-3/13-backtracking-2/README.md',
        difficulty='beginner',
        description='Find a path for a rat from the top-left to the bottom-right of a maze using only open cells.',
        statement=r'''Write `maze_path(grid)`. Return the first simple route from top left to bottom right as a string of moves. Use depth-first search in order D (down), L (left), R (right), U (up). A cell is 1 for open and 0 for blocked. Never revisit a cell on one route. Return None if impossible. An open singleton returns the empty string. Rectangular dimensions from 1 to 5.

**Examples**

```python
maze_path([[1,1],[1,1]])  # 'DR'
maze_path([[1,0],[0,1]])  # None
```''',
        starter=r'''def maze_path(grid):
    ...''',
        tests=r'''assert maze_path([[1,1],[1,1]]) == 'DR'
assert maze_path([[1,0],[0,1]]) == None
assert maze_path([[1]]) == ''
assert maze_path([[0]]) == None
assert maze_path([[1,1,1,0],[0,0,1,0],[1,1,1,0],[1,0,0,0],[1,1,1,1]]) == 'RRDDLLDDRRR'
assert maze_path([[1,1],[1,0]]) == None
assert maze_path([[1,0,1,1,1],[1,0,1,0,1],[1,1,1,0,1]]) == 'DDRRUURRDD'
assert maze_path([[1,1,1]]) == 'RR'
''',
        solution=r'''def maze_path(grid):
    m, n = len(grid), len(grid[0])
    seen, path = set(), []
    def search(r,c):
        if not (0 <= r < m and 0 <= c < n) or not grid[r][c] or (r,c) in seen:
            return False
        if (r,c) == (m-1,n-1):
            return True
        seen.add((r,c))
        for ch, dr, dc in [('D',1,0),('L',0,-1),('R',0,1),('U',-1,0)]:
            path.append(ch)
            if search(r+dr,c+dc):
                return True
            path.pop()
        seen.remove((r,c))
        return False
    return ''.join(path) if search(0,0) else None''',
        hints=['Track cells on the current path.', 'Try legal directions in the required order.', 'Unmark on a failed branch and distinguish None from an empty route.'],
        explanation='The first difference between two paths fixes their order, so a depth-first traversal in D,L,R,U order finds the first valid route. A branch cannot exceed the number of cells. Exponential worst-case search with O(rows·columns) working space.',
    ),
    P(
        slug='subsets-ii',
        title='Subsets II',
        topic='graphs-and-backtracking',
        module='sde-program/06-advanced-dsa-3/13-backtracking-2/README.md',
        difficulty='intermediate',
        description='Return all unique subsets of an array that may contain duplicates.',
        statement=r'''Write `unique_subsets(nums)`. Return all distinct subsets as sorted lists in lexicographic order. Each occurrence can be used once. Include the empty subset. Up to 14 signed integers.

**Examples**

```python
unique_subsets([2,1,2])  # [[], [1], [1, 2], [1, 2, 2], [2], [2, 2]]
unique_subsets([])  # [[]]
```''',
        starter=r'''def unique_subsets(nums):
    ...''',
        tests=r'''assert unique_subsets([2,1,2]) == [[], [1], [1, 2], [1, 2, 2], [2], [2, 2]]
assert unique_subsets([]) == [[]]
assert unique_subsets([0,0,0]) == [[], [0], [0, 0], [0, 0, 0]]
assert unique_subsets([1]) == [[], [1]]
assert unique_subsets([2,1]) == [[], [1], [1, 2], [2]]
assert unique_subsets([-1,2,-1]) == [[], [-1], [-1, -1], [-1, -1, 2], [-1, 2], [2]]
assert unique_subsets([1,2,1,2]) == [[], [1], [1, 1], [1, 1, 2], [1, 1, 2, 2], [1, 2], [1, 2, 2], [2], [2, 2]]''',
        solution=r'''def unique_subsets(nums):
    a = sorted(nums)
    out, path = [], []
    def visit(start):
        out.append(path[:])
        for i in range(start, len(a)):
            if i > start and a[i] == a[i-1]:
                continue
            path.append(a[i])
            visit(i+1)
            path.pop()
    visit(0)
    return out''',
        hints=['Sort equal candidates together.', 'Emit a copy at every node.', 'Skip equal siblings but allow the same value one level deeper.'],
        explanation='Each multiset has one canonical route using the first available copies. Skipping sibling duplicates removes all redundant paths. O(n·2^n) time including output and O(n) auxiliary storage.',
    ),
    P(
        slug='all-unique-permutations',
        title='All Unique Permutations',
        topic='graphs-and-backtracking',
        module='sde-program/06-advanced-dsa-3/13-backtracking-2/README.md',
        difficulty='intermediate',
        description='Return all unique permutations of an array that may contain duplicates.',
        statement=r'''Write `unique_orders(nums)`. Return all distinct permutations of the input integers as lists, in lexicographic order. Preserve multiplicities. Up to 8 signed integers. Empty input has one empty permutation.

**Examples**

```python
unique_orders([1,1,2])  # [[1, 1, 2], [1, 2, 1], [2, 1, 1]]
unique_orders([])  # [[]]
```''',
        starter=r'''def unique_orders(nums):
    ...''',
        tests=r'''assert unique_orders([1,1,2]) == [[1, 1, 2], [1, 2, 1], [2, 1, 1]]
assert unique_orders([]) == [[]]
assert unique_orders([3]) == [[3]]
assert unique_orders([1,1,1]) == [[1, 1, 1]]
assert unique_orders([2,-1,2]) == [[-1, 2, 2], [2, -1, 2], [2, 2, -1]]
assert unique_orders([3,1,2]) == [[1, 2, 3], [1, 3, 2], [2, 1, 3], [2, 3, 1], [3, 1, 2], [3, 2, 1]]
assert unique_orders([0,1,1,0]) == [[0, 0, 1, 1], [0, 1, 0, 1], [0, 1, 1, 0], [1, 0, 0, 1], [1, 0, 1, 0], [1, 1, 0, 0]]''',
        solution=r'''def unique_orders(nums):
    from collections import Counter
    freq = Counter(nums)
    keys = sorted(freq)
    out, path = [], []
    def visit():
        if len(path) == len(nums):
            out.append(path[:])
            return
        for x in keys:
            if freq[x]:
                freq[x] -= 1
                path.append(x)
                visit()
                path.pop()
                freq[x] += 1
    visit()
    return out''',
        hints=['Count copies of each value.', 'Iterate only sorted distinct choices.', 'Restore a copy when leaving a branch.'],
        explanation='A frequency represents interchangeable copies. A complete permutation consumes the entire multiset. Each distinct next value leads to a disjoint family. Worst-case O(n·n!) time with O(n) additional storage beyond results.',
    ),
]
