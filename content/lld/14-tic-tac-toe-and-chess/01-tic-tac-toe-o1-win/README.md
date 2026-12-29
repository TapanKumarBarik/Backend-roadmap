> **Track:** [14 · Tic-Tac-Toe & Chess](../README.md) · **Part 1 of 2**

# 14.1 · Tic-Tac-Toe with O(1) Win Detection

<!-- hero: lld -->
**Low-Level Design · Lecture 14.1 · 60 minutes** · Prerequisites: [11 · Requirements to Class Diagrams](../../11-requirements-to-class-diagrams/README.md) and [10 · Concurrency-Safe Design](../../10-concurrency-safe-design/README.md) (a lock per game).

> [!sixty]
> 1. **The board only stores.** `Board` holds cells and checks bounds; it never decides a winner. The `Game` owns turn order, status, history and a lock; a `WinStrategy` decides who won.
> 2. **O(1) win detection:** X adds `+1`, O adds `-1` to a running sum per row, column and both diagonals; the moment any sum reaches `±n` that player wins. No scanning, even for an N by N board.
> 3. **Validate everything, then mutate.** Bounds, occupied cell, wrong turn, game over and a stale move number are all checked **before** the first write, so a rejected move leaves no trace.
> 4. **Retries are detected by a move counter.** The client sends the number of moves it believes were played; a duplicate carries a number that no longer matches and is rejected as stale.
> 5. **One lock per game.** Concurrent games share nothing, so they never wait for each other.

## Roadmap

*"Design Tic-Tac-Toe for two players. Now make the board N by N. Now sketch Chess."* The interviewer is watching where win detection lives, whether you can make it constant time, and whether the game survives a retried or simultaneous request. This lecture builds the game from the counters up with runnable models, shows the pluggable win rule, and then the full code in Python and C#. Chess is the next lesson, and uses exactly the same split: storage, rules, owner of the turn.

After this lecture you will be able to:

- split `Board`, `Game` and a win rule, and say who owns what
- detect a win in O(1) per move with signed counters
- keep the check order that makes a rejected move harmless
- make a retried move idempotent with a move counter
- swap the win rule (connect-k) without touching the board
- lock per game, not per process

> [!key] **Board stores, rule decides, game owns turn and status. Validate first, mutate last, and detect wins with counters.**

<!-- play: lld-concurrency-lock-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw `Game → Board` and `Game → WinStrategy`. PDF: [Tic-Tac-Toe & Chess case study](/notes/lld-study-pack/lld-case-14-tic-tac-toe-and-chess.pdf). More hands-on: [Tic-Tac-Toe](/practice/code/lld-tic-tac-toe/).

## A puzzle: a 1000 by 1000 board

A tic-tac-toe variant is played on a 1000 by 1000 board and a win needs a full row. After each move you scan the row of the cell just played. How many cells does one move touch in the worst case, and how many does the counter method touch?

```python
n = 1000
scan_per_move = n                 # walk the whole row of the played cell
counters_per_move = 1             # update one row counter (and possibly a column and diagonals)
print(scan_per_move, counters_per_move)
print(n * n * scan_per_move)
```

Decide before you open the answer.

<details>
<summary>Answer</summary>

```text
1000 1
1000000000
```

Scanning touches **1,000 cells per move**, and over a full game of a million moves that is a **billion** reads. The counter method touches a constant number of integers per move: at most one row sum, one column sum and two diagonal sums. The memory cost is O(N) (two counters per row and column, plus two diagonals), which is the trade you state out loud.

</details>

## When this shows up in an interview

They are watching: (1) where win detection lives, (2) whether you use a `switch` on piece type, (3) how check detection avoids recursing forever, (4) whether turns and concurrency are handled.

| Question to ask | Why it changes the design |
| :--- | :--- |
| Only 3 by 3, or N by N? | Win detection must be O(1) per move, not a scan |
| Two humans, or an AI later? | Keep `Game` free of I/O; moves are plain commands |
| Online (two clients)? | A per-game lock, a move number, idempotent retries |
| Undo or replay? | Move records, Command-style history |

```mermaid
flowchart TD
  C["Client"] --> G["Game: turn, status, lock"]
  G --> B["Board: cells only"]
  G --> W["WinStrategy"]
  G --> H["Move history"]
```

| Concern | Tic-Tac-Toe | Invariant to say aloud |
| :--- | :--- | :--- |
| Storage | `Board`: n by n marks | The board never decides a winner |
| Position | `(row, col)` ints | Validate bounds once |
| Rules and outcome | `WinStrategy.record(...)` | Rules are pluggable, not baked into the board |
| Turn and status | `Game` | One owner of turn order and termination |
| Concurrency | A per-game lock | Concurrent games are independent |

## Step 1: requirements

### By hand

1. Two players alternate; `X` starts. Reject out-of-bounds, an occupied cell, the wrong turn, and any move after the game ended.
2. The board is `n` by `n`; a win is a full row, column, or either diagonal.
3. Win detection **per move is O(1)** and replaceable.
4. Online play: the same game must tolerate a retried move without applying it twice.

**Out of scope (say it):** an AI opponent, a UI, persistence, spectators.

## Step 2: win detection with signed counters

### By hand

Give X the value `+1` and O the value `-1`. Keep one sum per row, per column, and one for each diagonal. A row is full of X exactly when its sum is `+n`, and full of O when it is `-n`. After each move you update at most four integers and test them.

### Step 1: the counters

```python
class Counters:
    def __init__(self, n):
        self.n = n
        self.rows, self.cols = [0] * n, [0] * n
        self.diag = self.anti = 0

    def record(self, row, col, player):
        delta = 1 if player == "X" else -1
        self.rows[row] += delta
        self.cols[col] += delta
        if row == col:
            self.diag += delta
        if row + col == self.n - 1:
            self.anti += delta
        sums = (self.rows[row], self.cols[col], self.diag, self.anti)
        return any(abs(s) == self.n for s in sums)


c = Counters(3)
moves = [("X", 0, 0), ("O", 0, 1), ("X", 1, 1), ("O", 0, 2), ("X", 2, 2)]
print([c.record(r, k, p) for p, r, k in moves])
print(c.diag, c.rows[0])
```

```text
[False, False, False, False, True]
3 -1
```

X took the main diagonal: after the third X mark the diagonal sum reached `3`, so the last move reported a win while the earlier four did not. Row 0 holds X, O, O, so its sum is `-1`: mixed lines can never reach `±n`. One subtle point: a diagonal sum can only reach `±n` through a **full** diagonal, because every mark adds exactly one unit of one sign.

### Step 2: a draw is a counter too

A draw is just "the board is full and nobody won": keep a move count and compare with `n * n` **after** the win check, so that a winning move on the last cell is a win, not a draw.

## Step 3: the game owns turn, status and retries

### By hand

Write the checks in the order you will apply them: shape of the input, game over, stale move number, whose turn, bounds, occupied. The order is part of the contract: each check is cheaper or more general than the next, and **none of them writes anything**. Only after all pass does the game place the mark.

### Step 1: a retried request

```python
class Game:
    def __init__(self):
        self.moves, self.cells = 0, {}

    def play(self, player, cell, move_no):
        if move_no != self.moves:
            return "stale"                       # a retry: the counter already advanced
        if player != ("X" if self.moves % 2 == 0 else "O"):
            return "not your turn"
        if cell in self.cells:
            return "occupied"
        self.cells[cell] = player
        self.moves += 1
        return "ok"


g = Game()
print(g.play("X", (0, 0), 0))
print(g.play("X", (0, 0), 0))          # the same request again (a network retry)
print(g.play("O", (1, 1), 1), g.moves)
```

```text
ok
stale
ok 2
```

The first request was applied. Its retry arrived with `move_no = 0` but the game was already at 1, so it was rejected as `stale` and changed nothing: an at-least-once network gets an exactly-once game. In a real service the whole of `play` runs under the game's lock, so two simultaneous requests cannot both pass the checks. You build the full `Game` in the editor below.

## Step 4: swap the rule

A win rule is a **strategy** the game calls after each move. Counters are the fast rule for full rows. For Connect-Four or gomoku the winning line does not span the board, so the rule instead counts equal marks outward from the last move.

### Step 1: connect-k around the last cell

```python
def wins(board, row, col, k):
    mark = board[row][col]

    def run(dr, dc):
        n, r, c = 0, row + dr, col + dc
        while 0 <= r < len(board) and 0 <= c < len(board[0]) and board[r][c] == mark:
            n += 1
            r += dr
            c += dc
        return n

    return any(1 + run(dr, dc) + run(-dr, -dc) >= k for dr, dc in ((0, 1), (1, 0), (1, 1), (1, -1)))


b = [["X", "X", "X"], [None, "O", None], ["O", None, None]]
print(wins(b, 0, 1, 3), wins(b, 1, 1, 3), wins(b, 0, 1, 4))
```

```text
True False False
```

Three in a row through `(0, 1)`: yes; the `O` in the middle: no; and with `k = 4` the same row is not enough. Only the four lines through the last move are examined, so the cost is O(k) per move whatever the board size. You write this rule in the editor below.

## Step 5: the full code

````carousel
```python
from __future__ import annotations

import threading
from abc import ABC, abstractmethod
from enum import Enum


class Mark(Enum):
    X = 1
    O = -1

    @property
    def other(self) -> "Mark":
        return Mark.O if self is Mark.X else Mark.X


class Status(Enum):
    IN_PROGRESS = "in_progress"
    WON = "won"
    DRAW = "draw"


class IllegalMove(Exception):
    pass


class Board:
    """Storage + bounds only. It never decides who won."""

    def __init__(self, n: int = 3) -> None:
        self.n = n
        self._cells: list[list[Mark | None]] = [[None] * n for _ in range(n)]
        self._filled = 0

    def place(self, row: int, col: int, mark: Mark) -> None:
        if not (0 <= row < self.n and 0 <= col < self.n):
            raise IllegalMove("out of bounds")
        if self._cells[row][col] is not None:
            raise IllegalMove("cell occupied")
        self._cells[row][col] = mark
        self._filled += 1

    def is_full(self) -> bool:
        return self._filled == self.n * self.n

    def render(self) -> str:
        return "\n".join(" ".join(c.name if c else "." for c in row) for row in self._cells)


class WinStrategy(ABC):
    @abstractmethod
    def record(self, row: int, col: int, mark: Mark) -> bool:
        """Register a move. Return True if it completed a winning line."""


class LineCounterStrategy(WinStrategy):
    """O(1) per move: +1 for X, -1 for O; |sum| == n means a full line."""

    def __init__(self, n: int) -> None:
        self._n = n
        self._rows, self._cols = [0] * n, [0] * n
        self._diag = self._anti = 0

    def record(self, row: int, col: int, mark: Mark) -> bool:
        d, n = mark.value, self._n
        self._rows[row] += d
        self._cols[col] += d
        if row == col:
            self._diag += d
        if row + col == n - 1:
            self._anti += d
        return n in (abs(self._rows[row]), abs(self._cols[col]), abs(self._diag), abs(self._anti))


class Game:
    def __init__(self, n: int = 3, strategy: WinStrategy | None = None) -> None:
        self.board = Board(n)
        self._win = strategy or LineCounterStrategy(n)  # one strategy instance per game
        self._lock = threading.Lock()
        self.turn, self.status, self.winner, self.move_no = Mark.X, Status.IN_PROGRESS, None, 0

    def play(self, mark: Mark, row: int, col: int, expected_move_no: int | None = None) -> Status:
        with self._lock:
            if self.status is not Status.IN_PROGRESS:
                raise IllegalMove("game is over")
            if expected_move_no is not None and expected_move_no != self.move_no:
                raise IllegalMove("stale move")  # retry / double-click guard
            if mark is not self.turn:
                raise IllegalMove("not your turn")
            self.board.place(row, col, mark)  # raises before any state changes
            self.move_no += 1
            if self._win.record(row, col, mark):
                self.status, self.winner = Status.WON, mark
            elif self.board.is_full():
                self.status = Status.DRAW
            else:
                self.turn = mark.other
            return self.status


if __name__ == "__main__":
    g = Game()
    for who, r, c in [(Mark.X, 0, 0), (Mark.O, 1, 0), (Mark.X, 0, 1), (Mark.O, 1, 1), (Mark.X, 0, 2)]:
        g.play(who, r, c)
    assert g.status is Status.WON and g.winner is Mark.X

    d = Game()  # a full-board draw
    for i, (r, c) in enumerate([(0, 0), (0, 1), (0, 2), (1, 1), (1, 0), (1, 2), (2, 1), (2, 0), (2, 2)]):
        d.play(Mark.X if i % 2 == 0 else Mark.O, r, c)
    assert d.status is Status.DRAW

    e = Game()
    e.play(Mark.X, 1, 1, expected_move_no=0)
    for bad in (lambda: e.play(Mark.X, 0, 0), lambda: e.play(Mark.O, 1, 1), lambda: e.play(Mark.O, 9, 9),
                lambda: e.play(Mark.O, 0, 0, expected_move_no=0)):
        try:
            bad()
            raise SystemExit("should be rejected")
        except IllegalMove:
            pass

    big = Game(n=5)  # anti-diagonal on a 5x5, O(1) per move
    for i in range(5):
        big.play(Mark.X, i, 4 - i)
        if i < 4:
            big.play(Mark.O, 4, i + 1)  # O dawdles on the bottom row
    assert big.status is Status.WON and big.winner is Mark.X
    print(g.board.render())
    print("tic-tac-toe ok")
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;

namespace Lld.TicTacToe;

public enum Mark { X = 1, O = -1 }

public enum Status { InProgress, Won, Draw }

public sealed class IllegalMoveException(string message) : Exception(message);

public static class MarkExtensions
{
    public static Mark Other(this Mark m) => m == Mark.X ? Mark.O : Mark.X;
}

public sealed class Board(int n = 3)
{
    private readonly Mark?[,] _cells = new Mark?[n, n];
    private int _filled;

    public int N { get; } = n;

    public void Place(int row, int col, Mark mark)
    {
        if (row < 0 || row >= N || col < 0 || col >= N) throw new IllegalMoveException("out of bounds");
        if (_cells[row, col] is not null) throw new IllegalMoveException("cell occupied");
        _cells[row, col] = mark;
        _filled++;
    }

    public bool IsFull => _filled == N * N;
}

public interface IWinStrategy
{
    bool Record(int row, int col, Mark mark);
}

/// <summary>O(1) per move: +1 for X, -1 for O; |sum| == n means a full line.</summary>
public sealed class LineCounterStrategy(int n) : IWinStrategy
{
    private readonly int[] _rows = new int[n], _cols = new int[n];
    private int _diag, _anti;

    public bool Record(int row, int col, Mark mark)
    {
        var d = (int)mark;
        _rows[row] += d;
        _cols[col] += d;
        if (row == col) _diag += d;
        if (row + col == n - 1) _anti += d;
        return Math.Abs(_rows[row]) == n || Math.Abs(_cols[col]) == n
            || Math.Abs(_diag) == n || Math.Abs(_anti) == n;
    }
}

public sealed class Game
{
    private readonly object _gate = new();
    private readonly IWinStrategy _win;

    public Game(int n = 3, IWinStrategy? strategy = null)
    {
        Board = new Board(n);
        _win = strategy ?? new LineCounterStrategy(n);
    }

    public Board Board { get; }
    public Mark Turn { get; private set; } = Mark.X;
    public Status Status { get; private set; } = Status.InProgress;
    public Mark? Winner { get; private set; }
    public int MoveNo { get; private set; }

    public Status Play(Mark mark, int row, int col, int? expectedMoveNo = null)
    {
        lock (_gate)
        {
            if (Status != Status.InProgress) throw new IllegalMoveException("game is over");
            if (expectedMoveNo is { } e && e != MoveNo) throw new IllegalMoveException("stale move");
            if (mark != Turn) throw new IllegalMoveException("not your turn");

            Board.Place(row, col, mark); // throws before any state changes
            MoveNo++;
            if (_win.Record(row, col, mark)) { Status = Status.Won; Winner = mark; }
            else if (Board.IsFull) Status = Status.Draw;
            else Turn = mark.Other();
            return Status;
        }
    }
}

public static class Program
{
    private static void Rejects(Action a)
    {
        try { a(); throw new Exception("should be rejected"); }
        catch (IllegalMoveException) { }
    }

    public static void Main()
    {
        var g = new Game();
        foreach (var (who, r, c) in new[] { (Mark.X, 0, 0), (Mark.O, 1, 0), (Mark.X, 0, 1), (Mark.O, 1, 1), (Mark.X, 0, 2) })
            g.Play(who, r, c);
        if (g.Status != Status.Won || g.Winner != Mark.X) throw new Exception("X should win");

        var d = new Game();
        var cells = new[] { (0, 0), (0, 1), (0, 2), (1, 1), (1, 0), (1, 2), (2, 1), (2, 0), (2, 2) };
        for (var i = 0; i < cells.Length; i++)
            d.Play(i % 2 == 0 ? Mark.X : Mark.O, cells[i].Item1, cells[i].Item2);
        if (d.Status != Status.Draw) throw new Exception("draw expected");

        var e = new Game();
        e.Play(Mark.X, 1, 1, expectedMoveNo: 0);
        Rejects(() => e.Play(Mark.X, 0, 0));                    // wrong turn
        Rejects(() => e.Play(Mark.O, 1, 1));                    // occupied
        Rejects(() => e.Play(Mark.O, 9, 9));                    // bounds
        Rejects(() => e.Play(Mark.O, 0, 0, expectedMoveNo: 0)); // stale retry

        var big = new Game(5);
        for (var i = 0; i < 5; i++)
        {
            big.Play(Mark.X, i, 4 - i);
            if (i < 4) big.Play(Mark.O, 4, i + 1); // O dawdles on the bottom row
        }
        if (big.Status != Status.Won) throw new Exception("anti-diagonal win expected");
        Console.WriteLine("tic-tac-toe ok");
    }
}
```
````

**Extension points:** Connect-Four is a new `WinStrategy` (it needs the last move and a window scan; the board is unchanged). A computer player is a `Player` interface returning `(row, col)`; `Game` never reads stdin. Undo stores move records and a `retract` that also decrements the counters.

## Concurrency and edge cases

| # | Scenario | Risk | Mitigation |
| :--- | :--- | :--- | :--- |
| 1 | Both clients submit a move at the same time | Two moves applied for one turn | A per-game lock; validate the turn **inside** it |
| 2 | A client retries after a timeout | The move applied twice | `expected_move_no`; stale means reject and return the current state |
| 3 | Illegal input (bounds, occupied) | Partial mutation | Validate before changing counters or the turn |
| 4 | A move after the game ended | State corruption | Check the status first; a terminal state is immutable |
| 5 | Many games in one process | A global lock is a bottleneck | One lock **per game**; games share nothing |
| 6 | A huge N by N board | An O(N) scan per move | Row, column and diagonal counters: O(1) time, O(N) memory |

## When not to use the heavy version

| Situation | Do this instead |
| :--- | :--- |
| A 3 by 3 board, single player, 20 minutes | Scan the three lines through the last move |
| No online play | Skip the move number and the lock; name them |
| One win rule that never changes | A method, not a strategy hierarchy |

## Which tool?

| You see | Do this |
| :--- | :--- |
| "Win in constant time" | Signed counters per row, column, diagonals |
| "Connect-Four or gomoku" | A win strategy scanning outward from the last move |
| "Retry after a timeout" | A move number, reject stale |
| "Two games at once" | A lock per game |
| "Add an AI" | A `Player` interface; `Game` has no I/O |

## A recipe

```mermaid
flowchart TD
  A["Clarify size, players, online"] --> B["Board stores only"]
  B --> C["Game owns turn and status"]
  C --> D["WinStrategy: counters or connect-k"]
  D --> E["Validate, then mutate"]
  E --> F["Move number and a lock per game"]
```

## Tricks and traps

| Wrong design | Why it hurts | Fix |
| :--- | :--- | :--- |
| `Board.has_won()` | The board decides outcomes; hard to vary | A `WinStrategy` or the `Game` |
| An O(N) scan per move | A million-cell board is slow | Counters |
| Mutating before validating | A rejected move leaves a half-applied state | All checks first |
| A global lock for every game | A bottleneck | A lock per `Game` |
| `Game` reads stdin | Cannot test, cannot add an AI | Moves are plain commands |
| Counting a draw before a win | A winning last move reported as a draw | Win check first |

## Real-world examples

- **Online board games:** a server-authoritative game with a move number to dedupe retried requests.
- **Connect-Four and gomoku:** the same last-move line scan with a different `k`.
- **Collaborative editing and chess clocks:** a monotonically increasing counter to detect stale commands.
- **Bingo and Sudoku checkers:** per-line counters instead of rescans.

## Practice

Try each item before opening the answer.

### 1. By hand

On a 4 by 4 board, X holds three cells of the main diagonal and O has placed one mark on the same diagonal. What is the diagonal counter, and is it a win?

<details>
<summary>Answer</summary>

`+3 - 1 = +2`. It is **not** a win: a win needs `±4`. Because every mark adds one unit of one sign, the diagonal can reach `+4` only when all four cells are X.

</details>

### 2. Predict the output

```python
n = 3
rows = [0] * n
for player in ("X", "O", "X"):
    rows[0] += 1 if player == "X" else -1
print(rows[0], abs(rows[0]) == n)
```

<details>
<summary>Answer</summary>

```text
1 False
```

Two X and one O in row 0 give `1 + (-1) + 1 = 1`: not `±3`, so no win.

</details>

### 3. Find the bug

```python
moves = 8
cells_total = 9
won = True
status = "draw" if moves + 1 == cells_total else ("win" if won else "playing")
print(status)
```

What does it print, and what is wrong?

<details>
<summary>Answer</summary>

```text
draw
```

The ninth (last) move **won**, but the draw check ran first and called it a draw. Always check for a win **before** the board-full draw.

</details>

### 4. Where is the check order a contract?

A request arrives with the wrong turn **and** an out-of-bounds cell. Which error does the caller see, and why does it matter?

<details>
<summary>Answer</summary>

The order in the contract (game over, stale, turn, bounds, occupied) decides: here `not your turn`, because the turn is checked before the bounds. It matters because clients and tests depend on a **deterministic** error, and because every check happens before any write.

</details>

### 5. Why a move number and not a request id?

Both dedupe retries. Why does tic-tac-toe prefer the move number?

<details>
<summary>Answer</summary>

The game already has a natural counter, so the move number needs no extra storage, and it also catches a client that is simply **out of date** (it missed the opponent's move), not only exact duplicates. A request id is better when the same operation has no natural sequence.

</details>

### 6. Locks

Where does the lock live, and does one game block another?

<details>
<summary>Answer</summary>

Inside each `Game` instance. It guards that game's cells, counters, move number and status, so two games never contend; a process-wide lock would serialise every match for no benefit.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Game: Turns, Status and Retried Moves](/practice/code/game-turns-and-retries/):** an ordered set of checks, a move counter, and a status that ends the game.
- **[Pluggable Win Rule: Connect-K Around the Last Move](/practice/code/connect-k-win/):** a rule that examines only the four lines through the last move.

More: [Tic-Tac-Toe](/practice/code/lld-tic-tac-toe/) (counters for an n by n board).

## What you'd say in two minutes

> "I'd separate three responsibilities: the **Board** stores cells and checks bounds; **rules** are pluggable; the **Game** owns turn order, status and a lock. For Tic-Tac-Toe the rule is a **WinStrategy**: X adds +1 and O adds -1 to row, column and diagonal counters, so a win is `|sum| == n`, O(1) per move even for N by N, and Connect-Four is just another strategy that scans outward from the last move. `Game.play` validates game over, move number, turn and bounds before mutating, so a retried request is rejected as stale instead of applied twice, and it takes a per-game lock so two simultaneous requests cannot both pass the checks. Games share nothing, so they scale independently."

## Mini interview Q&A

<details>
<summary><strong>1. Where does win detection live, and why? [BASIC]</strong></summary>

In a `WinStrategy` called by the `Game`, not in the board. The board stores; rules vary (3 by 3, Connect-Four), and a board that decides winners cannot be reused.

</details>

<details>
<summary><strong>2. How is the win O(1)? [BASIC]</strong></summary>

Running signed sums per row, column and both diagonals: X adds +1, O adds -1, and a win is a sum of `±n`. Each move updates at most four integers.

</details>

<details>
<summary><strong>3. What does a draw check look like? [BASIC]</strong></summary>

A move count compared with `n * n`, **after** the win check.

</details>

<details>
<summary><strong>4. A client retries a move after a timeout. [SCENARIO]</strong></summary>

The request carries `expected_move_no`. The first copy advanced the counter, so the retry is stale and rejected with the current state, without touching anything.

</details>

<details>
<summary><strong>5. Two players submit at the same instant. [SCENARIO]</strong></summary>

A per-game lock; the turn is validated **inside** it. One is applied; the other fails `not your turn` or `stale`.

</details>

<details>
<summary><strong>6. Add Connect-Four. [SCENARIO]</strong></summary>

A new `WinStrategy` that counts equal marks outward from the last move along four lines; gravity is how the game chooses the cell. The board does not change.

</details>

<details>
<summary><strong>7. Add undo. [TRICKY]</strong></summary>

Store move records and a `retract` that removes the mark, decrements the counters, restores the turn and the move number. Counters must be reversible, or you rebuild them from the history.

</details>

<details>
<summary><strong>8. Why does the board not hold the turn? [TRICKY]</strong></summary>

The turn is game state, not board state; two boards can be compared or copied without dragging the whole game along, and one owner of turn order avoids contradictions.

</details>

## Quiz

1. Where should win detection live?
   - A) In a pluggable strategy or the `Game`, not in the board
   - B) In the board
   - C) In the client
   - D) In the database
2. How does the counter method detect a win?
   - A) It rescans the board
   - B) It sorts the moves
   - C) It compares strings
   - D) A signed sum per line reaches `±n`
3. What is the memory cost of the counters on an N by N board?
   - A) O(N squared)
   - B) O(N)
   - C) O(1)
   - D) O(log N)
4. In what order are the checks in `play`?
   - A) Mutate, then validate
   - B) Bounds only
   - C) Validate everything, then mutate
   - D) Randomly
5. How is a retried request detected?
   - A) A move number that no longer matches the move count
   - B) A timestamp
   - C) The player's name
   - D) The cell
6. Why check for a win before a draw?
   - A) Draws are rare
   - B) A winning move on the last cell must be a win
   - C) It is faster
   - D) The interviewer says so
7. Where does the lock live?
   - A) A global lock
   - B) In the client
   - C) In each `Game`, so games do not contend
   - D) In the board
8. How do you add Connect-Four?
   - A) Rewrite the board
   - B) Add a boolean
   - C) Add a thread
   - D) A new `WinStrategy`; the board is unchanged

<details>
<summary>Show Answer Key</summary>

1. **A**: the board only stores.
2. **D**: signed per-line sums.
3. **B**: two counters per row and column plus two diagonals.
4. **C**: a rejected move leaves no trace.
5. **A**: the counter already advanced.
6. **B**: last-cell wins.
7. **C**: games are independent.
8. **D**: a strategy.

</details>

For more practice, take the full quiz set [Tic-Tac-Toe design](/practice/quiz/lld-tic-tac-toe-win-strategy/) (16 questions).

## Glossary

- **Board:** storage for cells; never decides outcomes.
- **Game:** the owner of turn order, status, history and the lock.
- **WinStrategy:** a replaceable rule that says whether the last move won.
- **Counter:** a running sum per row, column or diagonal.
- **Stale request:** one whose move number no longer matches.
- **Idempotent:** applying it twice has the same effect as once.
- **Terminal state:** a finished game that no longer accepts moves.

## One-page cheat sheet

> [!cheatsheet] Tic-Tac-Toe with O(1) Win Detection — Master Cheat Sheet
> ### 1. Responsibilities & O(1) Win Math
> - **Clean Separation:** `Board` stores marks, `WinStrategy` decides win/draw, `Game` owns turn order, status, history, and the lock.
> - **Signed Counters:** `X = +1`, `O = -1`; maintain sums per row, column, and both diagonals; a win occurs when `|sum| == n` (`O(1)` time, `O(n)` space).
> - **Draw Check Order:** Check `moves == n * n` *after* the win check so a winning final move is not misclassified as a draw.
>
> ### 2. Validation, Retries & Variants
> - **Validate First, Mutate Last:** Check board shape, game-over status, stale move number, turn, bounds, and occupancy before mutating any state.
> - **Idempotent Retries:** Require `expected_move_no`; reject stale retries safely and return current state.
> - **Variants:** Swap `WinStrategy` for Connect-K by counting equal marks outward from the last move along 4 lines.
>
> ### 3. Interview Verification Checklist
> - [ ] Check win *before* draw when `moves == n * n`
> - [ ] Guard `play()` with `expected_move_no` under a single `Game` lock
> - [ ] Say aloud: *"Who owns the turn, and what happens if this request arrives twice?"*

## Check yourself

> [!check]
> - I can split `Board`, `Game` and a win rule
> - I can detect a win in O(1) with signed counters
> - I can order the checks so rejection changes nothing
> - I can make retried moves idempotent
> - I can swap in a connect-k rule
> - I can say why the lock is per game

## Go deeper on the site

- [Concurrency-Safe Design](../../10-concurrency-safe-design/README.md): per-owner locks
- [Behavioral Patterns I](../../08-behavioral-patterns-i/README.md): Strategy and Command (history, undo)
- [14.2 · Chess Pieces, Legality & Interview Prep](../02-chess-pieces-and-legality/README.md): the next lesson
- [Requirements to Class Diagrams](../../11-requirements-to-class-diagrams/README.md): the seven steps

## Further reading

- [Refactoring Guru: Strategy](https://refactoring.guru/design-patterns/strategy)
- [Wikipedia: Tic-tac-toe](https://en.wikipedia.org/wiki/Tic-tac-toe)
- [Wikipedia: Idempotence](https://en.wikipedia.org/wiki/Idempotence)

## Summary

- **Single-responsibility split:** Keep `Board` as pure storage, `WinStrategy` as the rule evaluator, and `Game` as the owner of turns, status, and the lock.
- **O(1) win detection:** Track signed row, column, and diagonal counters (`+1` / `-1`) in `O(n)` memory to detect wins in constant time, checking draws only after the win check.
- **Validate first, mutate last:** Verify game status, `expected_move_no`, player turn, bounds, and cell emptiness before writing to the board.
- **Swappable rules:** Isolate win evaluation behind `WinStrategy` so generalized rules like Connect-K plug in without changing `Board` or `Game`.

## Next

**[14.2 · Chess Pieces, Legality & Interview Prep](../02-chess-pieces-and-legality/README.md)**: polymorphic pieces, attack sets and legal moves.
