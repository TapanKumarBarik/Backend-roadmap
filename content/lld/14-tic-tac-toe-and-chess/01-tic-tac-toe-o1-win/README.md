> **Track:** [14 · Tic-Tac-Toe & Chess](../README.md) · **Part 1 of 2**

# 14.1 · Tic-Tac-Toe with O(1) Win Detection

## 1. Interview pressure

Interviewer: *"Design Tic-Tac-Toe for two players. Now make the board N×N with a win length of N. Now sketch Chess — pieces, legal moves, check and checkmate."*

They are watching for: (1) where win detection lives, (2) whether you use `switch(piece.type)`, (3) how you keep check detection from recursing forever, (4) whether turn and concurrency are handled.

**Clarify first:**

| Question | Why it changes the design |
| :--- | :--- |
| Only 3×3, or N×N? | Win detection must be O(1) per move, not O(N²) per move |
| Two humans, or AI later? | Keep `Game` free of I/O; moves are plain commands |
| Online (two clients)? | Per-game lock, turn + move-number validation, idempotent retries |
| Chess: castling, en passant, promotion, draw rules? | Which rules need **game-level** state vs piece-level logic |
| Undo / replay? | Move records → Command-style history |

```mermaid
flowchart TD
  Client["Client (CLI / WebSocket)"] --> Game["Game (turn, status, lock, history)"]
  Game --> Board["Board (cells only)"]
  Game --> Win["WinStrategy (Tic-Tac-Toe)"]
  Game --> Rules["Legal move filter (Chess)"]
  Rules --> Pieces["Piece subclasses (geometry)"]
  Pieces --> Board
```

---

## 2. Comparison matrix (memorize this)

| Concern | Tic-Tac-Toe | Chess | Invariant to say aloud |
| :--- | :--- | :--- | :--- |
| Storage | `Board` n×n of marks | `Board` map `Pos → Piece` | Board never decides a winner |
| Position | `(row, col)` ints | Immutable `Pos` value object | Validate bounds once, at construction |
| Move geometry | N/A | `Piece.pseudo_moves(board, at)` | No `switch(type)`; polymorphism |
| Rules / outcome | `WinStrategy.record(...)` | `Game.legal_moves` + attack tests | Rules are pluggable, not baked into the board |
| Turn + status | `Game` | `Game` | One owner of turn order and termination |
| Concurrency | Per-game lock | Per-game lock | Concurrent games are independent |

### Chess pieces by movement paradigm

| Piece | Paradigm | Shared base | Obstacle behavior |
| :--- | :--- | :--- | :--- |
| Rook, Bishop, Queen | Rays (slide until blocked) | `SlidingPiece` with direction table | Stop at first piece; capture if enemy |
| Knight, King | Fixed offsets | `StepPiece` with offset table | Jump / step; cannot land on friendly |
| Pawn | Asymmetric (push vs capture, double step) | `Piece` directly | Blocked by any piece ahead; captures diagonally only |

### Pseudo-legal vs legal (the pivotal distinction)

| Term | Meaning | Who computes it |
| :--- | :--- | :--- |
| **Pseudo-legal** | Matches piece geometry and blocking, **ignores** whether own king is left in check | `Piece.pseudo_moves` |
| **Attack set** | Squares a piece *threatens* (pawn differs from pawn *moves*) | `Piece.attacks` |
| **Legal** | Pseudo-legal **and** own king not attacked afterwards | `Game.legal_moves` (simulate → test → undo) |

```mermaid
flowchart TD
  A["Piece.pseudo_moves<br/>&rarr; Apply move on board"] --> C{"Own king attacked?<br/>(attack sets only)"}
  C -- no --> D["Keep: legal"]
  C -- yes --> E["Discard"]
  D --> F["Undo move"]
  E --> F
```

---

## 3. Walkthrough A — Tic-Tac-Toe with an O(1) win strategy

**Requirements**

1. Two players alternate; `X` starts. Reject out-of-bounds, occupied cell, wrong turn, moves after the game ended.
2. Board is `n × n`; win = a full row, column, or either diagonal.
3. Win detection **per move is O(1)**, and replaceable (Connect-Four rules, wrap-around variants).
4. Online play: the same `Game` must tolerate a retried move without applying it twice.

**Idea:** X contributes `+1`, O contributes `−1`. Keep a running sum per row, column, and both diagonals. Someone wins the instant any of their sums reaches `±n`. No scanning.

**Step 1: Validate Turn & Place Piece**

```mermaid
sequenceDiagram
  autonumber
  actor P as Player X
  participant G as Game
  participant B as Board

  P->>G: play(X, row, col, expected_move_no)
  G->>G: lock, validate turn, status, move_no
  G->>B: place(row, col, X)
  alt out of bounds or occupied
    B-->>G: IllegalMove
  else placed
    B-->>G: ok
  end
```

**Step 2: O(1) Win & Draw Check**

```mermaid
sequenceDiagram
  autonumber
  participant G as Game
  participant W as WinStrategy

  G->>W: record(row, col, X)
  W-->>G: won (bool)
  alt won
    G->>G: status = WON
  else not won
    G->>G: status = DRAW if full else turn = O
  end
```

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

**Extension points:** Connect-Four → new `WinStrategy` (needs the last move and a window scan; the board is unchanged). Computer player → a `Player` interface that returns `(row, col)`; `Game` never reads stdin. Undo → store move records and keep a `retract` that also decrements the counters.

---



---

**Next:** [14.2 · Chess Pieces, Legality & Interview Prep](../02-chess-pieces-and-legality/README.md)
