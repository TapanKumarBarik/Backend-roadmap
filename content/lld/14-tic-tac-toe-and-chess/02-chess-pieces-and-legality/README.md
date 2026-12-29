> **Track:** [14 · Tic-Tac-Toe & Chess](../README.md) · **Part 2 of 2**

# 14.2 · Chess Pieces, Legality & Interview Prep

<!-- hero: lld -->
**Low-Level Design · Lecture 14.2 · 65 minutes** · Prerequisites: [14.1 · Tic-Tac-Toe with O(1) Win Detection](../01-tic-tac-toe-o1-win/README.md) (the same split: storage, rules, owner of the turn).

> [!sixty]
> 1. **Pieces are polymorphic.** No `switch(piece.type)`. Rook, bishop and queen share one **sliding** base with a direction table; knight and king share one **step** base with an offset table; the pawn is its own case.
> 2. **The board owns positions.** A piece never stores its square, so there is one source of truth even while you simulate moves.
> 3. **Attacks are not moves.** A pawn pushes straight but attacks diagonally, even when nothing stands there. Check detection needs the attack set.
> 4. **Legal = pseudo-legal and your king is safe afterwards.** Simulate with apply and undo (`try / finally`), then ask one flat question: is my king attacked?
> 5. **Never let the attack test call `legal_moves`.** An enemy piece that is pinned still gives check; asking for its legal moves recurses forever.

## Roadmap

Chess is the standard follow-up to Tic-Tac-Toe because the *same* three responsibilities (a board that stores, rules that vary, a game that owns the turn) now meet real geometry. Interviewers watch for polymorphism instead of a type `switch`, for the difference between a move and an attack, and for how check detection avoids recursion. This lecture builds each idea by hand with runnable code, then shows the full class design in Python and C#.

After this lecture you will be able to:

- design the `Piece` hierarchy with shared sliding and step bases
- explain why the board, not the piece, owns the position
- tell a pawn's push from its attack, and say why check needs the second
- filter pseudo-legal moves into legal ones by simulating each move
- explain the recursion trap and the attack-versus-legal fix
- say what is missing from a sketch (castling, en passant, repetition) as game-level state

> [!key] **Geometry decides attacks; the king's safety filters moves. Keep the two questions apart and nothing recurses.**

<!-- play: lld-concurrency-lock-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw `Piece <|-- SlidingPiece` and `Game --> Board`. PDF: [Tic-Tac-Toe & Chess case study](/notes/lld-study-pack/lld-case-14-tic-tac-toe-and-chess.pdf). More hands-on: [Chess moves](/practice/code/lld-chess-moves/).

## A puzzle: does the pawn attack an empty square?

A white pawn stands on e4 and the square d5 is empty. A black king stands on d5's neighbour, c6. Can the black king step to d5, assuming nothing else is on the board? Decide whether the pawn matters before you open the answer.

```python
pawn = "e4"
file, rank = ord(pawn[0]) - 97, int(pawn[1])
pushes = [chr(97 + file) + str(rank + 1)]                       # straight ahead
attacks = [chr(97 + file + d) + str(rank + 1) for d in (-1, 1)] # diagonals
print(pushes, attacks)
print("d5" in pushes, "d5" in attacks)
```

<details>
<summary>Answer</summary>

```text
['e5'] ['d5', 'f5']
False True
```

The pawn **pushes** to `e5` but **attacks** `d5` and `f5`. So `d5` is forbidden for the black king even though no piece stands there: stepping onto an attacked square leaves the king in check. A design that reuses `pseudo_moves` for check detection would say the pawn does not cover `d5`, and would let the king walk into check.

</details>

## When this shows up in an interview

*"Sketch Chess: pieces, legal moves, check and checkmate."* They are watching: (1) polymorphism instead of a type switch, (2) where positions live, (3) move versus attack, (4) how legality avoids infinite recursion.

| Question to ask | Why it changes the design |
| :--- | :--- |
| Full rules or just movement? | Castling, en passant and repetition are game-level state |
| Is a move list needed, or only a yes/no? | `legal_moves` for the UI, `is_attacked` for check |
| Online? | Per-game lock and move number from 14.1 |
| Promotion? | The pawn is replaced by a new piece object |

```mermaid
flowchart TD
  G["Game: turn, status"] --> B["Board: squares"]
  B --> P["Piece"]
  P --> S["SlidingPiece"]
  P --> T["StepPiece"]
  P --> W["Pawn"]
```

## Step 1: pieces without a switch

### By hand

List what each piece needs. Rook, bishop and queen move along **rays** until blocked: they differ only in their direction lists. Knight and king move by fixed **offsets** and are never blocked along a path. The pawn pushes one way, captures another, and moves differently on its first step.

So the hierarchy has two shared bases and one special case. Each piece answers two questions: where can I move (`pseudo_moves`), and which squares do I attack (`attacks`).

### Step 1: one ray scan for three pieces

```python
def ray_squares(pieces, start, directions):
    out = []
    f0, r0 = ord(start[0]) - 97, int(start[1])
    for df, dr in directions:
        f, r = f0 + df, r0 + dr
        while 0 <= f < 8 and 1 <= r <= 8:
            sq = chr(97 + f) + str(r)
            out.append(sq)
            if sq in pieces:          # the first piece stops the ray (and is attacked)
                break
            f, r = f + df, r + dr
    return out


ROOK = [(1, 0), (-1, 0), (0, 1), (0, -1)]
BISHOP = [(1, 1), (1, -1), (-1, 1), (-1, -1)]
board = {"d4": "R", "d7": "p"}
print(len(ray_squares(board, "d4", ROOK)), len(ray_squares(board, "d4", BISHOP)))
print(len(ray_squares(board, "d4", ROOK + BISHOP)))
print("d8" in ray_squares(board, "d4", ROOK))
```

```text
13 13
26
False
```

A rook has 14 squares on an empty board; the black pawn on d7 stops the upward ray, so the rook scan returns **13** squares (the pawn on `d7` included, as it is attacked) and `d8`, behind the pawn, is not among them. The bishop has 13, and the queen is just the **union** of the two direction lists: no new loop. This is why the three pieces share one `SlidingPiece` base with `DIRS`.

### Step 2: the board owns positions

If a piece also stored `piece.pos`, then during simulation you would update two places and one of them would drift. Keep `squares: Map<Pos, Piece>` on the board and pass `at` into the piece's methods. A piece is a pure description of **how it moves**, which also lets two squares share the same immutable `Rook` object.

## Step 2: move versus attack

### By hand

For every piece except the pawn, the squares it can move to are the squares it attacks (a capture is just a move onto an enemy). The pawn breaks this twice: it **cannot** capture straight ahead, and it **does** attack its diagonals even when empty. Check detection asks "does any enemy attack the king's square?", so it must use `attacks`, not `pseudo_moves`.

### Step 1: a flat attack test

```python
def attacked(pieces, square, by_white):
    for sq, p in pieces.items():
        if p.isupper() != by_white:
            continue
        f, r = ord(sq[0]) - 97, int(sq[1])
        tf, tr = ord(square[0]) - 97, int(square[1])
        if p.upper() == "P":
            step = 1 if by_white else -1
            if tr == r + step and abs(tf - f) == 1:
                return True
        elif p.upper() == "N":
            if sorted((abs(tf - f), abs(tr - r))) == [1, 2]:
                return True
    return False


board = {"e4": "P", "b1": "N"}
print(attacked(board, "d5", True), attacked(board, "e5", True))
print(attacked(board, "c3", True), attacked(board, "b3", True))
```

```text
True False
True False
```

The pawn attacks `d5` but not `e5` (that is a push); the knight on b1 attacks `c3` and `a3` and `d2`, but not `b3`. The test looks at geometry only. It never asks whether the attacking piece is pinned, and it never calls any "legal" function, which is the whole point of the next two sections. You write the complete version, with sliders, in the editor below.

## Step 3: legal = pseudo-legal and safe

### By hand

For each pseudo-legal move of the side to play: apply it on the board, ask whether **your own king** is now attacked, undo it, and keep the move only if the answer was no. A pinned piece fails this test automatically: moving it opens a line to the king and the flat attack test sees it.

### Step 1: filter by simulation

```python
def king_square(pieces, mine):
    return next(sq for sq, p in pieces.items() if p == mine)


def exposes_rook_file(pieces, src, dst):
    after = dict(pieces)
    after[dst] = after.pop(src)             # apply on a copy: simplest correct simulation
    king = king_square(after, "K")
    enemy_rook = next(sq for sq, p in after.items() if p == "r")
    same_file = king[0] == enemy_rook[0]
    between = [sq for sq in after if sq[0] == king[0] and king[1] < sq[1] < enemy_rook[1]]
    return same_file and not between


board = {"e1": "K", "e2": "B", "e8": "r"}
print(exposes_rook_file(board, "e2", "d3"))    # the bishop is pinned to the king
print(exposes_rook_file(board, "e1", "d1"))    # the king steps off the file
```

```text
True
False
```

The bishop on e2 shields the king from the rook on e8. Moving it to `d3` leaves the file open, so that move is rejected; moving the king itself to `d1` leaves the file, so it is fine. The filter did not need a "pinned" concept: simulate, then ask the flat question. Apply and undo on the real board (with `try / finally`) is cheaper than copying; a copy is the safe version to say first in an interview. You write the filter in the editor below.

## Step 4: the full code

````carousel
```python
from __future__ import annotations

import threading
from abc import ABC, abstractmethod
from dataclasses import dataclass
from enum import Enum


class Color(Enum):
    WHITE = "white"
    BLACK = "black"

    @property
    def opp(self) -> "Color":
        return Color.BLACK if self is Color.WHITE else Color.WHITE


class IllegalMove(Exception):
    pass


@dataclass(frozen=True)
class Pos:
    row: int  # row 0 is rank 8 (Black's back rank)
    col: int  # col 0 is file a

    def __post_init__(self) -> None:
        if not (0 <= self.row < 8 and 0 <= self.col < 8):
            raise ValueError(f"({self.row},{self.col}) is off the board")

    @staticmethod
    def of(square: str) -> "Pos":  # "e2" -> Pos
        return Pos(8 - int(square[1]), ord(square[0]) - ord("a"))

    def offset(self, dr: int, dc: int) -> "Pos | None":
        r, c = self.row + dr, self.col + dc
        return Pos(r, c) if 0 <= r < 8 and 0 <= c < 8 else None


# ── Pieces: geometry only ───────────────────────────────────────────
class Piece(ABC):
    def __init__(self, color: Color) -> None:
        self.color = color

    @abstractmethod
    def pseudo_moves(self, board: "Board", at: Pos) -> list[Pos]:
        """Legal by geometry and blocking; ignores king safety."""

    def attacks(self, board: "Board", at: Pos) -> list[Pos]:
        return self.pseudo_moves(board, at)


class SlidingPiece(Piece):
    DIRS: tuple[tuple[int, int], ...] = ()

    def pseudo_moves(self, board, at):
        moves: list[Pos] = []
        for dr, dc in self.DIRS:
            p = at.offset(dr, dc)
            while p is not None:
                occupant = board.at(p)
                if occupant is None:
                    moves.append(p)
                else:
                    if occupant.color is not self.color:
                        moves.append(p)  # capture, then the ray stops
                    break
                p = p.offset(dr, dc)
        return moves


class StepPiece(Piece):
    OFFSETS: tuple[tuple[int, int], ...] = ()

    def pseudo_moves(self, board, at):
        moves: list[Pos] = []
        for dr, dc in self.OFFSETS:
            p = at.offset(dr, dc)
            if p is not None and (board.at(p) is None or board.at(p).color is not self.color):
                moves.append(p)
        return moves


ROOK_DIRS = ((1, 0), (-1, 0), (0, 1), (0, -1))
BISHOP_DIRS = ((1, 1), (1, -1), (-1, 1), (-1, -1))


class Rook(SlidingPiece):
    DIRS = ROOK_DIRS


class Bishop(SlidingPiece):
    DIRS = BISHOP_DIRS


class Queen(SlidingPiece):
    DIRS = ROOK_DIRS + BISHOP_DIRS


class Knight(StepPiece):
    OFFSETS = ((-2, -1), (-2, 1), (-1, -2), (-1, 2), (1, -2), (1, 2), (2, -1), (2, 1))


class King(StepPiece):
    OFFSETS = ROOK_DIRS + BISHOP_DIRS  # castling lives in Game: it needs history


class Pawn(Piece):
    def _dir(self) -> int:
        return -1 if self.color is Color.WHITE else 1

    def pseudo_moves(self, board, at):
        d, moves = self._dir(), []
        start_row = 6 if self.color is Color.WHITE else 1
        one = at.offset(d, 0)
        if one is not None and board.at(one) is None:
            moves.append(one)
            two = at.offset(2 * d, 0)
            if at.row == start_row and two is not None and board.at(two) is None:
                moves.append(two)
        for dc in (-1, 1):  # captures only when an enemy is there
            p = at.offset(d, dc)
            if p is not None and board.at(p) is not None and board.at(p).color is not self.color:
                moves.append(p)
        return moves

    def attacks(self, board, at):  # threatens diagonals even when empty
        return [p for dc in (-1, 1) if (p := at.offset(self._dir(), dc)) is not None]


# ── Board: storage + simulate/undo + attack test ────────────────────
@dataclass
class MoveRecord:
    src: Pos
    dst: Pos
    moved: Piece
    captured: Piece | None


class Board:
    def __init__(self) -> None:
        self._sq: dict[Pos, Piece] = {}

    @classmethod
    def standard(cls) -> "Board":
        b = cls()
        back = (Rook, Knight, Bishop, Queen, King, Bishop, Knight, Rook)
        for col, kind in enumerate(back):
            b.put(Pos(0, col), kind(Color.BLACK))
            b.put(Pos(7, col), kind(Color.WHITE))
            b.put(Pos(1, col), Pawn(Color.BLACK))
            b.put(Pos(6, col), Pawn(Color.WHITE))
        return b

    def at(self, p: Pos) -> Piece | None:
        return self._sq.get(p)

    def put(self, p: Pos, piece: Piece) -> None:
        self._sq[p] = piece

    def pieces(self, color: Color) -> list[tuple[Pos, Piece]]:
        return [(p, pc) for p, pc in self._sq.items() if pc.color is color]  # snapshot

    def king_pos(self, color: Color) -> Pos:
        return next(p for p, pc in self._sq.items() if isinstance(pc, King) and pc.color is color)

    def apply(self, src: Pos, dst: Pos) -> MoveRecord:
        moved, captured = self._sq.pop(src), self._sq.get(dst)
        self._sq[dst] = moved
        return MoveRecord(src, dst, moved, captured)

    def undo(self, rec: MoveRecord) -> None:
        del self._sq[rec.dst]
        self._sq[rec.src] = rec.moved
        if rec.captured is not None:
            self._sq[rec.dst] = rec.captured

    def is_attacked(self, target: Pos, by: Color) -> bool:
        """Flat check: asks attackers for their attack sets. No legal-move recursion."""
        return any(target in pc.attacks(self, p) for p, pc in self.pieces(by))


# ── Game: turn order, legality, outcome ─────────────────────────────
class Game:
    def __init__(self, board: Board | None = None, turn: Color = Color.WHITE) -> None:
        self.board, self.turn = board or Board.standard(), turn
        self._lock = threading.Lock()

    def in_check(self, color: Color) -> bool:
        return self.board.is_attacked(self.board.king_pos(color), color.opp)

    def legal_moves(self, color: Color) -> list[tuple[Pos, Pos]]:
        result = []
        for src, piece in self.board.pieces(color):
            for dst in piece.pseudo_moves(self.board, src):  # pseudo_moves returns a list (eager)
                rec = self.board.apply(src, dst)
                try:
                    safe = not self.in_check(color)
                finally:
                    self.board.undo(rec)  # always restore, even on error
                if safe:
                    result.append((src, dst))
        return result

    def outcome(self, color: Color) -> str:
        no_moves = not self.legal_moves(color)
        if self.in_check(color):
            return "checkmate" if no_moves else "check"
        return "stalemate" if no_moves else "ok"

    def play(self, src: str, dst: str) -> str:
        with self._lock:
            s, d = Pos.of(src), Pos.of(dst)
            piece = self.board.at(s)
            if piece is None or piece.color is not self.turn:
                raise IllegalMove("no piece of yours on the source square")
            if (s, d) not in self.legal_moves(self.turn):
                raise IllegalMove("illegal move")
            self.board.apply(s, d)
            if isinstance(piece, Pawn) and d.row in (0, 7):
                self.board.put(d, Queen(piece.color))  # promotion replaces the piece object
            self.turn = self.turn.opp
            return self.outcome(self.turn)


if __name__ == "__main__":
    g = Game()
    assert len(g.legal_moves(Color.WHITE)) == 20  # standard opening position

    # Fool's mate: 1. f3 e5 2. g4 Qh4#
    for s, d in [("f2", "f3"), ("e7", "e5"), ("g2", "g4")]:
        g.play(s, d)
    assert g.play("d8", "h4") == "checkmate"

    # Pinned rook may only move along the pin line
    b = Board()
    b.put(Pos.of("e1"), King(Color.WHITE))
    b.put(Pos.of("e2"), Rook(Color.WHITE))
    b.put(Pos.of("e8"), Rook(Color.BLACK))
    b.put(Pos.of("h8"), King(Color.BLACK))
    pinned = {d for s, d in Game(b).legal_moves(Color.WHITE) if s == Pos.of("e2")}
    assert pinned == {Pos.of(f"e{r}") for r in range(3, 9)}, pinned

    # Pawn promotion
    p = Board()
    p.put(Pos.of("a1"), King(Color.WHITE))
    p.put(Pos.of("h8"), King(Color.BLACK))
    p.put(Pos.of("c7"), Pawn(Color.WHITE))
    pg = Game(p)
    pg.play("c7", "c8")
    assert isinstance(p.at(Pos.of("c8")), Queen)
    print("chess ok")
```
<!-- slide -->
```csharp
using System;
using System.Collections.Generic;
using System.Linq;

namespace Lld.Chess;

public enum Color { White, Black }

public static class ColorExt
{
    public static Color Opp(this Color c) => c == Color.White ? Color.Black : Color.White;
}

public sealed class IllegalMoveException(string message) : Exception(message);

public readonly record struct Pos
{
    public int Row { get; }  // row 0 is rank 8 (Black's back rank)
    public int Col { get; }  // col 0 is file a

    public Pos(int row, int col)
    {
        if (row is < 0 or > 7 || col is < 0 or > 7)
            throw new ArgumentOutOfRangeException(nameof(row), $"({row},{col}) is off the board");
        Row = row;
        Col = col;
    }

    public static Pos Of(string sq) => new(8 - (sq[1] - '0'), sq[0] - 'a');

    public Pos? Offset(int dr, int dc)
    {
        int r = Row + dr, c = Col + dc;
        return r is >= 0 and < 8 && c is >= 0 and < 8 ? new Pos(r, c) : null;
    }
}

// ── Pieces: geometry only ───────────────────────────────────────────
public abstract class Piece(Color color)
{
    public Color Color { get; } = color;

    public abstract List<Pos> PseudoMoves(Board b, Pos at); // List => eager, safe to mutate board after

    public virtual List<Pos> Attacks(Board b, Pos at) => PseudoMoves(b, at);
}

public abstract class SlidingPiece(Color color) : Piece(color)
{
    protected abstract (int Dr, int Dc)[] Dirs { get; }

    public override List<Pos> PseudoMoves(Board b, Pos at)
    {
        var moves = new List<Pos>();
        foreach (var (dr, dc) in Dirs)
        {
            var p = at.Offset(dr, dc);
            while (p is { } sq)
            {
                var occupant = b.At(sq);
                if (occupant is null) moves.Add(sq);
                else
                {
                    if (occupant.Color != Color) moves.Add(sq); // capture, then the ray stops
                    break;
                }
                p = sq.Offset(dr, dc);
            }
        }
        return moves;
    }
}

public abstract class StepPiece(Color color) : Piece(color)
{
    protected abstract (int Dr, int Dc)[] Offsets { get; }

    public override List<Pos> PseudoMoves(Board b, Pos at)
    {
        var moves = new List<Pos>();
        foreach (var (dr, dc) in Offsets)
            if (at.Offset(dr, dc) is { } p && (b.At(p) is not { } o || o.Color != Color))
                moves.Add(p);
        return moves;
    }
}

public static class Dirs
{
    public static readonly (int, int)[] Rook = { (1, 0), (-1, 0), (0, 1), (0, -1) };
    public static readonly (int, int)[] Bishop = { (1, 1), (1, -1), (-1, 1), (-1, -1) };
    public static readonly (int, int)[] All = Rook.Concat(Bishop).ToArray();
}

public sealed class Rook(Color c) : SlidingPiece(c) { protected override (int Dr, int Dc)[] Dirs => Lld.Chess.Dirs.Rook; }
public sealed class Bishop(Color c) : SlidingPiece(c) { protected override (int Dr, int Dc)[] Dirs => Lld.Chess.Dirs.Bishop; }
public sealed class Queen(Color c) : SlidingPiece(c) { protected override (int Dr, int Dc)[] Dirs => Lld.Chess.Dirs.All; }

public sealed class Knight(Color c) : StepPiece(c)
{
    protected override (int Dr, int Dc)[] Offsets { get; } =
        { (-2, -1), (-2, 1), (-1, -2), (-1, 2), (1, -2), (1, 2), (2, -1), (2, 1) };
}

public sealed class King(Color c) : StepPiece(c) // castling lives in Game: it needs history
{
    protected override (int Dr, int Dc)[] Offsets => Dirs.All;
}

public sealed class Pawn(Color c) : Piece(c)
{
    private int Dir => Color == Color.White ? -1 : 1;

    public override List<Pos> PseudoMoves(Board b, Pos at)
    {
        var moves = new List<Pos>();
        var startRow = Color == Color.White ? 6 : 1;
        if (at.Offset(Dir, 0) is { } one && b.At(one) is null)
        {
            moves.Add(one);
            if (at.Row == startRow && at.Offset(2 * Dir, 0) is { } two && b.At(two) is null)
                moves.Add(two);
        }
        foreach (var dc in new[] { -1, 1 }) // captures only when an enemy is there
            if (at.Offset(Dir, dc) is { } p && b.At(p) is { } o && o.Color != Color)
                moves.Add(p);
        return moves;
    }

    public override List<Pos> Attacks(Board b, Pos at) => // threatens diagonals even when empty
        new[] { -1, 1 }.Select(dc => at.Offset(Dir, dc)).OfType<Pos>().ToList();
}

// ── Board: storage + simulate/undo + attack test ────────────────────
public sealed record MoveRecord(Pos Src, Pos Dst, Piece Moved, Piece? Captured);

public sealed class Board
{
    private readonly Dictionary<Pos, Piece> _sq = new();

    public static Board Standard()
    {
        var b = new Board();
        Func<Color, Piece>[] back =
            { c => new Rook(c), c => new Knight(c), c => new Bishop(c), c => new Queen(c),
              c => new King(c), c => new Bishop(c), c => new Knight(c), c => new Rook(c) };
        for (var col = 0; col < 8; col++)
        {
            b.Put(new Pos(0, col), back[col](Color.Black));
            b.Put(new Pos(7, col), back[col](Color.White));
            b.Put(new Pos(1, col), new Pawn(Color.Black));
            b.Put(new Pos(6, col), new Pawn(Color.White));
        }
        return b;
    }

    public Piece? At(Pos p) => _sq.TryGetValue(p, out var piece) ? piece : null;
    public void Put(Pos p, Piece piece) => _sq[p] = piece;

    public List<(Pos Pos, Piece Piece)> Pieces(Color c) =>
        _sq.Where(kv => kv.Value.Color == c).Select(kv => (kv.Key, kv.Value)).ToList(); // snapshot

    public Pos KingPos(Color c) => _sq.First(kv => kv.Value is King && kv.Value.Color == c).Key;

    public MoveRecord Apply(Pos src, Pos dst)
    {
        var moved = _sq[src];
        _sq.Remove(src);
        _sq.TryGetValue(dst, out var captured);
        _sq[dst] = moved;
        return new MoveRecord(src, dst, moved, captured);
    }

    public void Undo(MoveRecord r)
    {
        _sq.Remove(r.Dst);
        _sq[r.Src] = r.Moved;
        if (r.Captured is not null) _sq[r.Dst] = r.Captured;
    }

    /// <summary>Flat check over attack sets. No legal-move recursion.</summary>
    public bool IsAttacked(Pos target, Color by) =>
        Pieces(by).Any(x => x.Piece.Attacks(this, x.Pos).Contains(target));
}

// ── Game: turn order, legality, outcome ─────────────────────────────
public sealed class Game(Board? board = null, Color turn = Color.White)
{
    private readonly object _gate = new();
    public Board Board { get; } = board ?? Board.Standard();
    public Color Turn { get; private set; } = turn;

    public bool InCheck(Color c) => Board.IsAttacked(Board.KingPos(c), c.Opp());

    public List<(Pos Src, Pos Dst)> LegalMoves(Color c)
    {
        var result = new List<(Pos, Pos)>();
        foreach (var (src, piece) in Board.Pieces(c))
            foreach (var dst in piece.PseudoMoves(Board, src))
            {
                var rec = Board.Apply(src, dst);
                try { if (!InCheck(c)) result.Add((src, dst)); }
                finally { Board.Undo(rec); } // always restore
            }
        return result;
    }

    public string Outcome(Color c)
    {
        var noMoves = LegalMoves(c).Count == 0;
        if (InCheck(c)) return noMoves ? "checkmate" : "check";
        return noMoves ? "stalemate" : "ok";
    }

    public string Play(string src, string dst)
    {
        lock (_gate)
        {
            Pos s = Pos.Of(src), d = Pos.Of(dst);
            var piece = Board.At(s);
            if (piece is null || piece.Color != Turn) throw new IllegalMoveException("no piece of yours there");
            if (!LegalMoves(Turn).Contains((s, d))) throw new IllegalMoveException("illegal move");

            Board.Apply(s, d);
            if (piece is Pawn && d.Row is 0 or 7) Board.Put(d, new Queen(piece.Color)); // promotion
            Turn = Turn.Opp();
            return Outcome(Turn);
        }
    }
}

public static class Program
{
    public static void Main()
    {
        var g = new Game();
        if (g.LegalMoves(Color.White).Count != 20) throw new Exception("opening has 20 moves");

        g.Play("f2", "f3");
        g.Play("e7", "e5");
        g.Play("g2", "g4");
        if (g.Play("d8", "h4") != "checkmate") throw new Exception("fool's mate");

        var b = new Board(); // pinned rook may only move along the pin line
        b.Put(Pos.Of("e1"), new King(Color.White));
        b.Put(Pos.Of("e2"), new Rook(Color.White));
        b.Put(Pos.Of("e8"), new Rook(Color.Black));
        b.Put(Pos.Of("h8"), new King(Color.Black));
        var pinned = new Game(b).LegalMoves(Color.White).Where(m => m.Src == Pos.Of("e2")).Select(m => m.Dst).ToHashSet();
        var expected = Enumerable.Range(3, 6).Select(r => Pos.Of($"e{r}")).ToHashSet();
        if (!pinned.SetEquals(expected)) throw new Exception("pin handling");

        var p = new Board();
        p.Put(Pos.Of("a1"), new King(Color.White));
        p.Put(Pos.Of("h8"), new King(Color.Black));
        p.Put(Pos.Of("c7"), new Pawn(Color.White));
        new Game(p).Play("c7", "c8");
        if (p.At(Pos.Of("c8")) is not Queen) throw new Exception("promotion");
        Console.WriteLine("chess ok");
    }
}
```
````

**Beyond the sketch (say what is missing: it is a strength):** castling needs *has-king-moved*, *has-rook-moved* and "does not pass through check"; en passant needs the **last move** (`en_passant_target`); the fifty-move and threefold repetition rules need a **move history or position hash**. All of these are **game-level** state, never boolean flags sprinkled on `Pawn` and `Rook`. Promotion replaces the pawn with a new `Queen` (or chosen piece) object.

## Concurrency and edge cases

| # | Scenario | Risk | Mitigation |
| :--- | :--- | :--- | :--- |
| 1 | Both clients submit a move simultaneously | Two moves applied for one turn | Per-game lock; validate `turn` **inside** it |
| 2 | Client retries after a timeout | Move applied twice | `expected_move_no`; stale means reject and return the state |
| 3 | Illegal input (bounds, occupied) | Partial mutation | Validate before mutating anything |
| 4 | Move after game end | State corruption | Status check first; a terminal state is immutable |
| 5 | Many games in one process | A global lock is a bottleneck | One lock **per game** |
| 6 | The check test recurses into legal moves | Stack overflow | `is_attacked` uses `attacks`, never `legal_moves` |
| 7 | Simulation mutates the board and throws | Corrupt board | `try / finally` undo, or simulate on a copy |
| 8 | Lazy iterators plus mutation (C#) | Enumerating a mutating collection | Return a `List<T>` (`ToList()`) before applying moves |
| 9 | A pawn reaches the last rank | An `isPromoted` flag bloats `Pawn` | A pawn *becomes* a new piece object |
| 10 | En passant or castling | Flags on pieces, swept every turn | State on `Game`, reset each half-move |

## When not to use the heavy version

| Situation | Do this instead |
| :--- | :--- |
| A 20-minute round, "just the moves" | Piece classes and `pseudo_moves`; name check and castling as next steps |
| A fixed puzzle (find mate in two) | Functions over a dict of squares; no hierarchy |
| One rule set forever | Skip pluggable rules; keep polymorphic pieces |

## Which tool?

| You see | Do this |
| :--- | :--- |
| "Rook, bishop and queen move alike" | A `SlidingPiece` base with a direction table |
| "Knight and king" | A `StepPiece` base with an offset table |
| "Is the king in check?" | An attack set; never `legal_moves` |
| "Which moves are legal?" | Pseudo-legal, simulate, flat attack test, undo |
| "Pawn promotion" | Replace the object |
| "Castling, en passant" | Game-level state |

## A recipe

```mermaid
flowchart TD
  A["Piece hierarchy"] --> B["Board owns squares"]
  B --> C["attacks vs pseudo_moves"]
  C --> D["is_attacked: geometry only"]
  D --> E["legal = simulate + safe king"]
  E --> F["Game: turn, status, lock"]
```

## Tricks and traps

> [!pitfall]
> **The check test that called itself.** A match engine decided "is this move legal?" by asking "does it leave my king in check?". It answered *that* by asking "can any enemy piece **legally** capture my king?", and *legally* meant calling `legal_moves(opponent)`. For each opponent move that asked whether it left the opponent's king in check, which asked for *our* legal moves again.
>
> In pinned positions the mutual recursion never bottomed out and the process died mid-broadcast, dropping neighbouring games on the same pod. **Fix:** separate **attack** from **legal**. "Is square S attacked?" needs only geometry (knight offsets, pawn diagonals, sliding rays), never the attacker's king safety: an enemy piece pinned to its own king still *gives check*.

```mermaid
sequenceDiagram
  participant G as legal_moves(White)
  participant C as in_check(White)
  participant O as legal_moves(Black)
  G->>C: king attacked after move?
  C->>O: can Black legally capture?
  O->>C: does that move leave Black in check?
  C->>G: can White legally capture...
```

| Smell | Fix |
| :--- | :--- |
| `if piece.type == "ROOK"` ladders | Polymorphic `Piece`; a shared `SlidingPiece` |
| `Board.has_won()` | A `WinStrategy` or `Game` outcome; the board stores |
| Rook, bishop and queen each re-implement ray loops | One `SlidingPiece` with a direction table |
| Pieces store `(row, col)` **and** the board does | The board is the single source of truth |
| Raw `int[]` positions passed everywhere | An immutable `Pos`; validate once |
| `isPromoted` on `Pawn` | Replace the object with a `Queen` |
| `canBeEnPassantCaptured` on every pawn | `Game.en_passant_target`, cleared each half-move |
| A check test that calls `legal_moves` | Attack sets only; no recursion |
| One global lock for every game | A lock per `Game` instance |

## Real-world examples

- **Chess engines** (Stockfish and friends): pseudo-legal generation followed by a king-safety filter, and attack tables for check.
- **Online chess servers:** a per-game lock and a move number to dedupe retried moves.
- **Other board games** (checkers, Go, shogi): the same `Board` and polymorphic pieces with different rule objects.
- **Game engines in general:** attack or influence maps separated from move validation.

## Practice

Try each item before opening the answer.

### 1. By hand

A black rook stands on a1 and a white knight on a4 with nothing else between. Which squares of the a-file does the rook attack?

<details>
<summary>Answer</summary>

`a2`, `a3` and `a4`. The ray stops at the first piece, which is attacked, and nothing behind it is. The knight on a4 is attacked, but `a5` to `a8` are not.

</details>

### 2. Predict the output

```python
white_pawn = (4, 4)          # file e (index 4), rank 4
attacks = [(white_pawn[0] + d, white_pawn[1] + 1) for d in (-1, 1)]
print(attacks)
```

<details>
<summary>Answer</summary>

```text
[(3, 5), (5, 5)]
```

Two diagonal squares one rank ahead: file indexes 3 and 5 (d and f), rank 5.

</details>

### 3. Find the bug

```python
def in_check(pieces, color):
    return any(move_ends_on_king(m) for m in legal_moves(pieces, other(color)))
```

What goes wrong?

<details>
<summary>Answer</summary>

`in_check` calls `legal_moves`, and `legal_moves` calls `in_check` to filter, so the two recurse until the stack overflows (and a pinned enemy piece would also be wrongly ignored). Use an attack test that depends only on geometry.

</details>

### 4. Why does the board own the position?

<details>
<summary>Answer</summary>

When you simulate a move you change one place. If the piece also stored its square, a second place would have to change too, and a missed update leaves the two disagreeing. One owner removes that class of bugs.

</details>

### 5. Promotion

How do you model a pawn reaching the last rank?

<details>
<summary>Answer</summary>

Replace the pawn object with a new `Queen` (or the chosen piece) on the same square. An `isPromoted` flag would make every `Pawn` method branch on it.

</details>

### 6. Apply and undo

Why `try / finally` around a simulated move?

<details>
<summary>Answer</summary>

If the check test throws, the board must still be restored; otherwise a failed legality check leaves the real game in a half-moved state.

</details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Chess: Is This Square Attacked?](/practice/code/square-attacked/):** attack geometry only: rays, offsets and the pawn's diagonals.
- **[Chess: Legal Moves Without Recursion](/practice/code/pinned-piece-filter/):** simulate each pseudo-legal move and keep it only when your king is safe.

More: [Chess moves](/practice/code/lld-chess-moves/) (how each piece moves).

## What you'd say in two minutes

> "`Piece` is polymorphic, so there is no `switch` on type. Rook, bishop and queen share **SlidingPiece** with a direction table; knight and king share **StepPiece** with an offset table; the pawn is special because it pushes and captures differently. The board owns positions, so a piece never stores its square. A move is legal if it is pseudo-legal and, after simulating it with apply and undo, my king is not in an enemy **attack set**. Pawns attack diagonally even on empty squares, so `attacks` is separate from `pseudo_moves`. Crucially, check detection never calls `legal_moves`, which prevents the infinite recursion. Castling, en passant and repetition are game-level state, and promotion replaces the pawn with a new piece. Concurrency is the per-game lock and move number from Tic-Tac-Toe."

## Mini interview Q&A

<details>
<summary><strong>1. How do you avoid a switch on piece type? [BASIC]</strong></summary>

Polymorphism: each piece implements `pseudo_moves` and `attacks`. Shared behaviour sits in `SlidingPiece` and `StepPiece` bases driven by direction and offset tables.

</details>

<details>
<summary><strong>2. Why does the board hold positions? [BASIC]</strong></summary>

One source of truth. Two copies (`piece.pos` and `board[pos]`) drift apart while you simulate moves.

</details>

<details>
<summary><strong>3. Move versus attack? [BASIC]</strong></summary>

They differ only for the pawn: it pushes straight but attacks diagonally, even on an empty square. Check detection needs attacks.

</details>

<details>
<summary><strong>4. How do you compute legal moves? [SCENARIO]</strong></summary>

Generate pseudo-legal moves, apply each, ask whether my king is attacked, undo, and keep the safe ones. Pins fall out of this for free.

</details>

<details>
<summary><strong>5. How do you detect checkmate and stalemate? [SCENARIO]</strong></summary>

No legal moves: checkmate if the king is attacked, stalemate if it is not.

</details>

<details>
<summary><strong>6. Why is recursion a danger? [TRICKY]</strong></summary>

If check detection asks for the opponent's legal moves, which ask about check, it never ends. Attack sets depend only on geometry.

</details>

<details>
<summary><strong>7. Where do castling and en passant live? [TRICKY]</strong></summary>

On the `Game`: has-moved sets, `en_passant_target`, a history for repetition. Never flags on the pieces.

</details>

<details>
<summary><strong>8. How do you model promotion? [TRICKY]</strong></summary>

Replace the pawn object with a new piece on that square.

</details>

## Quiz

1. How are move rules kept free of a `switch` on type?
   - A) A big `if` ladder
   - B) Polymorphic pieces with shared sliding and step bases
   - C) A string for each piece
   - D) A database lookup
2. Who owns a piece's position?
   - A) The piece
   - B) The client
   - C) The board
   - D) The game clock
3. Which piece attacks squares it cannot move to?
   - A) The rook
   - B) The knight
   - C) The queen
   - D) The pawn
4. What makes a move legal?
   - A) It is pseudo-legal and leaves your own king unattacked
   - B) It is pseudo-legal
   - C) It captures
   - D) It is the first move
5. What must `is_attacked` never call?
   - A) The attack tables
   - B) `legal_moves`
   - C) The board
   - D) A ray scan
6. Why `try / finally` around a simulated move?
   - A) Speed
   - B) Style
   - C) The board is restored even when the check test throws
   - D) Logging
7. Where does en passant state live?
   - A) On every pawn
   - B) On the board squares
   - C) In the client
   - D) On the `Game`
8. How is promotion modelled?
   - A) A flag on `Pawn`
   - B) Replace the object with a new piece
   - C) A second board
   - D) A new game

<details>
<summary>Show Answer Key</summary>

1. **B**: polymorphism and shared bases.
2. **C**: one source of truth.
3. **D**: the pawn attacks diagonals it cannot push to.
4. **A**: the king-safety filter.
5. **B**: that is the recursion trap.
6. **C**: the board is restored.
7. **D**: game-level state.
8. **B**: replace the pawn object.

</details>

For more practice, take the full quiz set [Chess legality](/practice/quiz/lld-chess-legality/) (16 questions).

## Glossary

- **Pseudo-legal move:** matches the piece's geometry and blocking, ignoring king safety.
- **Legal move:** pseudo-legal and leaves your own king unattacked.
- **Attack set:** the squares a piece covers, including empty ones.
- **Sliding piece:** moves along rays (rook, bishop, queen).
- **Step piece:** moves by fixed offsets (knight, king).
- **Pin:** a piece that shields its king from a line attack.
- **Apply and undo:** simulate a move on the real board and restore it afterwards.

## One-page cheat sheet

> [!cheatsheet] Chess Pieces, Legality & Interview Prep — Master Cheat Sheet
> ### 1. Piece Hierarchy & Board State
> - **Polymorphic Geometry:** `Piece` (abstract) → `SlidingPiece` (`DIRS`), `StepPiece` (`OFFSETS`), and `Pawn`.
> - **Board Storage & Undo:** `Board` owns `Pos → Piece` and provides `apply(src, dst)` / `undo(record)` for safe move simulation.
> - **Game State:** Track castling rights, en passant target, and move history; handle promotion by replacing the piece object.
>
> ### 2. Attacks vs. Legal Moves
> - **Separate Attacks from Moves:** `attacks()` differs from `pseudo_moves()` for pawns (diagonal capture vs. straight push).
> - **No Infinite Recursion:** `is_attacked(king_square, by)` queries `attacks()` only—never `legal_moves()`.
> - **Legality & Mate:** Filter `pseudo_legal` by `apply → my king attacked? → undo` (`try/finally`). When no legal moves exist, check → checkmate, else stalemate.
>
> ### 3. Interview Verification Checklist
> - [ ] Keep `attacks()` purely geometric so check detection never calls `legal_moves()`
> - [ ] Always `undo(record)` in `try/finally` when simulating candidate moves
> - [ ] Say aloud: *"Is this a move question or an attack question?"*

## Check yourself

> [!check]
> - I can design the piece hierarchy without a type switch
> - I can say why the board owns positions
> - I can tell a pawn's push from its attack
> - I can filter pseudo-legal moves into legal ones
> - I can explain the recursion trap and its fix
> - I can name what is missing from a sketch

## Go deeper on the site

- [14.1 · Tic-Tac-Toe with O(1) Win Detection](../01-tic-tac-toe-o1-win/README.md): turn, status, retries
- [Behavioral Patterns I](../../08-behavioral-patterns-i/README.md): Strategy and Command
- [Concurrency-Safe Design](../../10-concurrency-safe-design/README.md): a lock per game

## Further reading

- [Chess Programming Wiki: Check](https://www.chessprogramming.org/Check)
- [Chess Programming Wiki: Move Generation](https://www.chessprogramming.org/Move_Generation)
- [Refactoring Guru: Polymorphism](https://refactoring.guru/replace-conditional-with-polymorphism)

## Summary

- **Geometric pieces:** Factor movement into `SlidingPiece`, `StepPiece`, and `Pawn` so each piece only knows board geometry and never game rules.
- **Attacks vs. moves:** Keep `attacks()` distinct from `pseudo_moves()` (especially for pawns) so `is_attacked()` never recurses into `legal_moves()`.
- **Simulate-and-undo legality:** Filter pseudo-legal moves by applying them on `Board`, checking king safety, and restoring the `undo` record in `try/finally`.
- **Outcome & special rules:** Distinguish checkmate from stalemate when legal moves are empty, and track castling, en passant, and promotion in `Game` state.

## Next

**[15 · Splitwise: Expense Sharing](../../15-splitwise-expense-sharing/README.md)**: money, balances and settling up.
