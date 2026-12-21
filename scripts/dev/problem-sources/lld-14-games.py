# LLD 14 (Tic-Tac-Toe and chess): four problems. Games: a Game that owns turn, status and retried moves; a pluggable win rule (connect-k around the last move). Chess: attack sets (pawns attack diagonally) and legal moves as pseudo-legal moves filtered by one flat attack test.
# Build: python scripts/dev/code-problem-builder.py scripts/dev/problem-sources/lld-14-games.py
L1 = 'lld/14-tic-tac-toe-and-chess/01-tic-tac-toe-o1-win/README.md'
L2 = 'lld/14-tic-tac-toe-and-chess/02-chess-pieces-and-legality/README.md'

PROBLEMS = [
P(
    slug='game-turns-and-retries', title='Game: Turns, Status and Retried Moves', topic='python-fundamentals', difficulty='intermediate', module=L1,
    description='A tic-tac-toe game that owns the turn, the status and the move number, so a retried request is rejected as stale instead of applied twice.',
    related=[
        {'slug': 'connect-k-win', 'why': 'Make the win rule pluggable: connect-k around the last move.'},
        {'slug': 'lld-tic-tac-toe', 'why': 'O(1) win counters for an n by n board.'},
    ],
    statement=r'''Write a class `Game` for a 3 by 3 tic-tac-toe game that plays over a network, so a client may **retry** a request. The game, not the board, owns turn order, status and a **move counter**.

**Creating one:** `Game()`. `X` moves first. Rows and columns are `0, 1, 2`.

**`play(player, row, col, move_no)`** places a mark and returns the new status string. `move_no` is the number of moves the client **believes have been played so far** (`0` for the first move).

Checks, **in this order**; the first failure raises and **changes nothing**:

1. `player` not `"X"` or `"O"`, or `row`/`col`/`move_no` not whole numbers (`bool` is not a number): `ValueError("bad input")`.
2. The game is already over: `RuntimeError("game over")`.
3. `move_no` differs from the real number of moves played: `RuntimeError("stale")`. (This is how a retry is detected: the first copy already advanced the counter.)
4. It is not `player`'s turn: `RuntimeError("not your turn")`.
5. `row`/`col` outside `0..2`: `ValueError("out of bounds")`.
6. The cell is taken: `ValueError("occupied")`.

Then place the mark and return the status: `"X wins"` or `"O wins"` when that mark completes a row, a column or a diagonal; `"draw"` when the board is full and nobody won (a winning move on the last cell is a win); otherwise `"playing"`.

**Properties:** `status` (`"playing"`, `"X wins"`, `"O wins"` or `"draw"`), `moves` (number played), `turn` (`"X"` or `"O"`, whose turn it is, or `None` when over), `cell(row, col)` returns `"X"`, `"O"` or `None`.

**Example**

```python
g = Game()
g.play("X", 0, 0, 0)    # 'playing'
g.play("X", 0, 0, 0)    # RuntimeError: stale   (a retry of the same request)
g.play("O", 1, 1, 1)    # 'playing'
```''',
    starter=r'''class Game:
    def __init__(self):
        ...

    def play(self, player, row, col, move_no):
        ...

    @property
    def status(self):
        ...

    @property
    def moves(self):
        ...

    @property
    def turn(self):
        ...

    def cell(self, row, col):
        ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

def msg(call, *args):
    try:
        call(*args)
    except (ValueError, RuntimeError) as e:
        return type(e).__name__ + ":" + str(e)
    return None

g = Game()
assert g.status == "playing" and g.moves == 0 and g.turn == "X" and g.cell(0, 0) is None
assert g.play("X", 0, 0, 0) == "playing" and g.moves == 1 and g.turn == "O" and g.cell(0, 0) == "X"
assert msg(g.play, "X", 0, 0, 0) == "RuntimeError:stale"
assert msg(g.play, "X", 1, 1, 1) == "RuntimeError:not your turn"
assert msg(g.play, "O", 0, 0, 1) == "ValueError:occupied"
assert msg(g.play, "O", 3, 0, 1) == "ValueError:out of bounds" and msg(g.play, "O", 0, -1, 1) == "ValueError:out of bounds"
assert g.moves == 1 and g.turn == "O"
assert g.play("O", 1, 1, 1) == "playing" and g.play("X", 0, 1, 2) == "playing" and g.play("O", 2, 2, 3) == "playing"
assert g.play("X", 0, 2, 4) == "X wins" and g.status == "X wins" and g.turn is None and g.moves == 5
assert msg(g.play, "O", 2, 0, 5) == "RuntimeError:game over" and msg(g.play, "O", 2, 0, 99) == "RuntimeError:game over"
assert g.cell(2, 0) is None
c = Game()
for i, (p, r, k) in enumerate([("X", 0, 0), ("O", 0, 1), ("X", 1, 0), ("O", 1, 1)]):
    c.play(p, r, k, i)
assert c.play("X", 2, 0, 4) == "X wins"
d = Game()
for i, (p, r, k) in enumerate([("X", 0, 0), ("O", 0, 1), ("X", 0, 2), ("O", 1, 1), ("X", 1, 0), ("O", 1, 2), ("X", 2, 1), ("O", 2, 0)]):
    assert d.play(p, r, k, i) == "playing"
assert d.play("X", 2, 2, 8) == "draw" and d.status == "draw" and d.turn is None
e = Game()
for i, (p, r, k) in enumerate([("X", 0, 0), ("O", 0, 1), ("X", 0, 2), ("O", 1, 1), ("X", 1, 0), ("O", 1, 2), ("X", 2, 1), ("O", 2, 0)]):
    e.play(p, r, k, i)
f = Game()
for i, (p, r, k) in enumerate([("X", 0, 0), ("O", 1, 0), ("X", 0, 1), ("O", 1, 1), ("X", 2, 2), ("O", 1, 2)]):
    f.play(p, r, k, i)
assert f.status == "O wins" and f.moves == 6
h = Game()
for i, (p, r, k) in enumerate([("X", 0, 2), ("O", 0, 0), ("X", 1, 1), ("O", 0, 1)]):
    h.play(p, r, k, i)
assert h.play("X", 2, 0, 4) == "X wins"
j = Game()
for i, (p, r, k) in enumerate([("X", 0, 0), ("O", 0, 1), ("X", 1, 1), ("O", 0, 2), ("X", 2, 2)]):
    j.play(p, r, k, i)
assert j.status == "X wins"
k = Game()
for bad in (("Z", 0, 0, 0), ("x", 0, 0, 0), (None, 0, 0, 0), ("X", 1.5, 0, 0), ("X", True, 0, 0), ("X", 0, "0", 0), ("X", 0, 0, 0.0), ("X", 0, 0, True), ("X", 0, 0, None)):
    assert msg(k.play, *bad) == "ValueError:bad input"
assert k.moves == 0 and k.turn == "X"
assert msg(k.play, "X", 5, 5, 3) == "RuntimeError:stale"
assert msg(k.play, "O", 5, 5, 0) == "RuntimeError:not your turn"
assert msg(k.play, "X", 5, 5, 0) == "ValueError:out of bounds"
assert msg(k.play, "Z", 5, 5, 3) == "ValueError:bad input"
m = Game()
m.play("X", 1, 1, 0)
assert msg(m.play, "O", 1, 1, 0) == "RuntimeError:stale" and msg(m.play, "O", 1, 1, 1) == "ValueError:occupied"
assert msg(m.play, "X", 0, 0, 1) == "RuntimeError:not your turn"
assert m.moves == 1''',
    solution=r'''def _whole(x):
    return type(x) is int


class Game:
    def __init__(self):
        self._cells = [[None] * 3 for _ in range(3)]
        self._moves = 0
        self._status = "playing"

    def play(self, player, row, col, move_no):
        if player not in ("X", "O") or type(player) is not str or not (_whole(row) and _whole(col) and _whole(move_no)):
            raise ValueError("bad input")
        if self._status != "playing":
            raise RuntimeError("game over")
        if move_no != self._moves:
            raise RuntimeError("stale")
        if player != self.turn:
            raise RuntimeError("not your turn")
        if not (0 <= row < 3 and 0 <= col < 3):
            raise ValueError("out of bounds")
        if self._cells[row][col] is not None:
            raise ValueError("occupied")
        self._cells[row][col] = player
        self._moves += 1
        c = self._cells
        lines = [c[row], [c[r][col] for r in range(3)]]
        if row == col:
            lines.append([c[i][i] for i in range(3)])
        if row + col == 2:
            lines.append([c[i][2 - i] for i in range(3)])
        if any(all(cell == player for cell in line) for line in lines):
            self._status = player + " wins"
        elif self._moves == 9:
            self._status = "draw"
        return self._status

    @property
    def status(self):
        return self._status

    @property
    def moves(self):
        return self._moves

    @property
    def turn(self):
        if self._status != "playing":
            return None
        return "X" if self._moves % 2 == 0 else "O"

    def cell(self, row, col):
        return self._cells[row][col]''',
    explanation=r'''The game is the single owner of three things the board must not know about: whose turn it is, whether play is still open, and **how many moves have happened**. The move counter is the retry guard. A client sends `move_no` with every request; the first copy advances the counter, so a duplicate arrives with a number that no longer matches and is rejected as `stale` without touching anything. That is how an at-least-once network gets an exactly-once game.

The order of checks matters and is part of the contract: shape of the input, then game over, then staleness, then turn, then geometry. Every check happens **before** any mutation, so a rejected request leaves no trace, and the win test only looks at the lines through the cell just placed. In a real service the whole of `play` runs under a per-game lock, and games share nothing, so unrelated games never wait for each other.''',
    hints=[
        r'''Keep `_moves` and derive the turn from it: even means X.''',
        r'''Do all the checks first, in the order given, and only then write the cell.''',
        r'''After placing, only the row, the column and (if the cell is on them) the two diagonals can have been completed.''',
    ],
),
P(
    slug='connect-k-win', title='Pluggable Win Rule: Connect-K Around the Last Move', topic='python-fundamentals', difficulty='intermediate', module=L1,
    description='A win rule that looks only at the four lines through the last move, so tic-tac-toe, gomoku and connect-four are the same code with a different k.',
    related=[
        {'slug': 'game-turns-and-retries', 'why': 'The game that calls the rule after each move.'},
        {'slug': 'lld-tic-tac-toe', 'why': 'The O(1) counter version for full rows only.'},
    ],
    statement=r'''A win rule should be a **strategy** the game calls after every move, so changing the game does not change the board. Write a function:

`wins(board, row, col, k)`

- `board` is a list of equal-length lists (rows) whose cells are `None` or a one-character string (a mark such as `"X"`).
- `(row, col)` is the cell just played; it must hold a mark.
- Return `True` when that mark has **`k` or more in a row** (horizontal, vertical or either diagonal) **through** `(row, col)`, else `False`.
- Look only at the four lines through the last move: do not scan the whole board.

`ValueError` when `board` is not a non-empty list of equal-length lists, when `k` is not a whole number `>= 1` (`bool` not allowed), when `row`/`col` are not whole numbers or are off the board, or when the cell is empty. A cell that is not `None` or a one-character string is also a `ValueError`.

**Example**

```python
b = [["X", "X", "X"], [None, "O", None], ["O", None, None]]
wins(b, 0, 1, 3)    # True    three in the top row
wins(b, 1, 1, 3)    # False
wins(b, 0, 1, 4)    # False   needs 4
```''',
    starter=r'''def wins(board, row, col, k):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

b = [["X", "X", "X"], [None, "O", None], ["O", None, None]]
assert wins(b, 0, 1, 3) is True and wins(b, 0, 0, 3) is True and wins(b, 0, 2, 3) is True
assert wins(b, 1, 1, 3) is False and wins(b, 2, 0, 3) is False
assert wins(b, 0, 1, 4) is False and wins(b, 0, 1, 2) is True and wins(b, 0, 1, 1) is True
col = [["O", None, None], ["O", "X", None], ["O", None, "X"]]
assert wins(col, 1, 0, 3) is True and wins(col, 1, 1, 3) is False and wins(col, 2, 2, 2) is True
d1 = [["X", None, None], [None, "X", None], [None, None, "X"]]
assert wins(d1, 1, 1, 3) is True and wins(d1, 0, 0, 3) is True and wins(d1, 2, 2, 3) is True
d2 = [[None, None, "O"], [None, "O", None], ["O", None, None]]
assert wins(d2, 1, 1, 3) is True and wins(d2, 0, 2, 3) is True
assert wins(d2, 1, 1, 4) is False
mixed = [["X", "O", "X"], ["O", "X", "O"], ["O", "X", "O"]]
assert wins(mixed, 1, 1, 3) is False
big = [[None] * 5 for _ in range(5)]
for c in range(4):
    big[2][c] = "X"
assert wins(big, 2, 3, 4) is True and wins(big, 2, 0, 5) is False
big[2][4] = "X"
assert wins(big, 2, 2, 5) is True
gap = [["X", "X", None, "X", "X"]]
assert wins(gap, 0, 0, 3) is False and wins(gap, 0, 4, 3) is False and wins(gap, 0, 1, 2) is True
other = [["X", "X", "O", "X", "X"]]
assert wins(other, 0, 1, 3) is False
dia = [[None] * 6 for _ in range(6)]
for i in range(1, 5):
    dia[i][i + 1] = "X"
assert wins(dia, 2, 3, 4) is True and wins(dia, 2, 3, 5) is False
anti = [[None] * 6 for _ in range(6)]
for i in range(4):
    anti[i][5 - i] = "O"
assert wins(anti, 3, 2, 4) is True and wins(anti, 0, 5, 4) is True and wins(anti, 0, 5, 5) is False
single = [["X"]]
assert wins(single, 0, 0, 1) is True and wins(single, 0, 0, 2) is False
rect = [["X", "X", "X", "X"], [None, None, None, None]]
edge = [[None, "X"], ["X", None]]
assert wins(rect, 0, 2, 4) is True and wins(rect, 0, 2, 5) is False
assert wins(edge, 0, 1, 2) is True and wins(edge, 1, 0, 2) is True and wins(edge, 0, 1, 3) is False
mid = [["X", "O", "O"], ["O", "X", "O"], ["O", "O", "X"]]
assert wins(mid, 1, 1, 3) is True
for bad in ([], None, "abc", [["X"], ["X", "O"]], [[]], [None], [["XX"]], [[5]], ((None,),)):
    assert raises(ValueError, wins, bad, 0, 0, 1)
for bad in (0, -1, 1.5, True, "3", None):
    assert raises(ValueError, wins, b, 0, 0, bad)
for bad in ((3, 0), (0, 3), (-1, 0), (0, -1), (1.0, 0), (0, True), ("0", 0), (None, 0)):
    assert raises(ValueError, wins, b, bad[0], bad[1], 3)
assert raises(ValueError, wins, b, 1, 0, 3) and raises(ValueError, wins, b, 2, 2, 3)''',
    solution=r'''def _whole(x):
    return type(x) is int


def wins(board, row, col, k):
    if type(board) is not list or not board or any(type(r) is not list for r in board):
        raise ValueError("board must be a non-empty list of lists")
    width = len(board[0])
    if width == 0 or any(len(r) != width for r in board):
        raise ValueError("rows must have the same non-zero length")
    for r in board:
        for cell in r:
            if cell is not None and (type(cell) is not str or len(cell) != 1):
                raise ValueError("cells are None or one-character strings")
    if not _whole(k) or k < 1:
        raise ValueError("k must be a whole number >= 1")
    if not _whole(row) or not _whole(col) or not (0 <= row < len(board) and 0 <= col < width):
        raise ValueError("cell is off the board")
    mark = board[row][col]
    if mark is None:
        raise ValueError("the cell is empty")

    def run(dr, dc):
        count, r, c = 0, row + dr, col + dc
        while 0 <= r < len(board) and 0 <= c < width and board[r][c] == mark:
            count += 1
            r += dr
            c += dc
        return count

    for dr, dc in ((0, 1), (1, 0), (1, 1), (1, -1)):
        if 1 + run(dr, dc) + run(-dr, -dc) >= k:
            return True
    return False''',
    explanation=r'''The rule looks only at the **four lines through the last move**: across, down and the two diagonals. For each line it counts how many equal marks extend in one direction and then the opposite direction from the played cell and adds the cell itself. Because only lines through the new mark can have been completed by it, the cost is O(k) per move and does not depend on the size of the board, so a 1000 by 1000 gomoku game stays as fast as tic-tac-toe.

With `k = 3` on a 3 by 3 board this is tic-tac-toe; `k = 5` on a larger grid is gomoku; connect-four is `k = 4` with gravity handled by the game when it chooses the cell. The board never decides who won: the game asks the rule. That separation is the point of the lecture's `WinStrategy`.''',
    hints=[
        r'''Count equal marks outward from the cell in one direction, then in the opposite direction.''',
        r'''Check the four direction pairs: (0,1), (1,0), (1,1), (1,-1); the total is `1 + forward + backward`.''',
        r'''Stop counting at the board edge or at the first cell that is not the same mark.''',
    ],
),
P(
    slug='square-attacked', title='Chess: Is This Square Attacked?', topic='python-fundamentals', difficulty='advanced', module=L2,
    description='Attack geometry only: sliding rays, knight and king offsets, and pawns that attack diagonally even where no enemy stands. No king-safety recursion.',
    related=[
        {'slug': 'pinned-piece-filter', 'why': 'Use the attack test to filter pseudo-legal moves into legal ones.'},
        {'slug': 'lld-chess-moves', 'why': 'How each piece moves.'},
    ],
    statement=r'''Check detection must not call "is this move legal?", or the two questions recurse forever. It only needs **attack geometry**. Write:

`attacked(pieces, square, by)`

- `pieces` maps a square (`"a1"` to `"h8"`) to a piece letter: `K Q R B N P` for **white** (upper case) and `k q r b n p` for **black** (lower case).
- `square` is any square; `by` is `"white"` or `"black"`.
- Return `True` when **some piece of colour `by` attacks `square`**, else `False`. The square itself may be empty, or hold a piece of either colour.

How pieces attack (geometry only; whether the attacking piece is pinned **does not matter**):

- **Rook / bishop / queen** slide along their lines until the first piece in the way (of either colour); they attack that first square but nothing behind it.
- **Knight** attacks the 8 L-shaped squares (jumping); **king** the 8 adjacent squares.
- **Pawn:** a white pawn attacks the two squares diagonally **forward** (towards rank 8), a black pawn diagonally towards rank 1, **whether or not anything stands there**. A pawn does **not** attack the square straight ahead.

`ValueError` when `pieces` is not a dict, a key is not a valid square, a value is not one of `KQRBNPkqrbnp`, `square` is not a valid square, or `by` is not `"white"` / `"black"`.

**Example**

```python
pieces = {"e1": "K", "e8": "r", "d2": "P"}
attacked(pieces, "e1", "black")    # True   the rook sees down the file
attacked(pieces, "c3", "white")    # True   the d2 pawn attacks c3 and e3 (empty squares)
attacked(pieces, "d3", "white")    # False  a pawn does not attack straight ahead
```''',
    starter=r'''def attacked(pieces, square, by):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

p = {"e1": "K", "e8": "r", "d2": "P"}
assert attacked(p, "e1", "black") is True
assert attacked(p, "c3", "white") is True and attacked(p, "e3", "white") is True
assert attacked(p, "d3", "white") is False and attacked(p, "d1", "white") is True and attacked(p, "c1", "white") is False
assert attacked(p, "e7", "black") is True and attacked(p, "a8", "black") is True and attacked(p, "e2", "black") is True
assert attacked(p, "d7", "black") is False
blocked = {"e1": "R", "e4": "p", "e8": "k"}
assert attacked(blocked, "e4", "white") is True and attacked(blocked, "e5", "white") is False and attacked(blocked, "e8", "white") is False
assert attacked(blocked, "e3", "white") is True and attacked(blocked, "a1", "white") is True and attacked(blocked, "h1", "white") is True
assert attacked(blocked, "d2", "white") is False
mine = {"a1": "R", "a3": "N"}
assert attacked(mine, "a3", "white") is True and attacked(mine, "a4", "white") is False and attacked(mine, "a2", "white") is True
n = {"d4": "N"}
for sq in ("b3", "b5", "c2", "c6", "e2", "e6", "f3", "f5"):
    assert attacked(n, sq, "white") is True
for sq in ("d5", "e4", "c3", "e5", "d6", "b4", "d4"):
    assert attacked(n, sq, "white") is False
assert attacked(n, "b3", "black") is False
kg = {"d4": "k"}
for sq in ("c3", "c4", "c5", "d3", "d5", "e3", "e4", "e5"):
    assert attacked(kg, sq, "black") is True
assert attacked(kg, "d6", "black") is False and attacked(kg, "d4", "black") is False
bi = {"c1": "B"}
assert attacked(bi, "h6", "white") is True and attacked(bi, "a3", "white") is True and attacked(bi, "c2", "white") is False
bi2 = {"c1": "B", "e3": "n"}
assert attacked(bi2, "e3", "white") is True and attacked(bi2, "f4", "white") is False
qu = {"d4": "Q"}
assert attacked(qu, "d8", "white") is True and attacked(qu, "h8", "white") is True and attacked(qu, "a1", "white") is True and attacked(qu, "h4", "white") is True
assert attacked(qu, "e6", "white") is False and attacked(qu, "b5", "white") is False
qu2 = {"d4": "Q", "d6": "P"}
assert attacked(qu2, "d6", "white") is True and attacked(qu2, "d7", "white") is False
wp = {"e4": "P"}
assert attacked(wp, "d5", "white") is True and attacked(wp, "f5", "white") is True
assert attacked(wp, "e5", "white") is False and attacked(wp, "d3", "white") is False and attacked(wp, "f3", "white") is False and attacked(wp, "e4", "white") is False
bp = {"e5": "p"}
assert attacked(bp, "d4", "black") is True and attacked(bp, "f4", "black") is True
assert attacked(bp, "e4", "black") is False and attacked(bp, "d6", "black") is False and attacked(bp, "f6", "black") is False
edge = {"a2": "P"}
assert attacked(edge, "b3", "white") is True and attacked(edge, "a3", "white") is False
edge2 = {"h7": "p"}
assert attacked(edge2, "g6", "black") is True and attacked(edge2, "h6", "black") is False
pin = {"e1": "K", "e2": "B", "e8": "r", "d7": "b"}
assert attacked(pin, "e2", "black") is True and attacked(pin, "e1", "black") is False
assert attacked({"a1": "R", "h1": "r"}, "h1", "white") is True and attacked({"a1": "R", "h1": "r"}, "a1", "black") is True
assert attacked({}, "e4", "white") is False and attacked({}, "e4", "black") is False
both = {"d4": "Q", "e5": "q"}
assert attacked(both, "e5", "white") is True and attacked(both, "d4", "black") is True
assert attacked(both, "e5", "black") is False and attacked(both, "d4", "white") is False
for bad in (None, [], [("e1", "K")], "e1"):
    assert raises(ValueError, attacked, bad, "e4", "white")
for bad in ({"i1": "K"}, {"a9": "K"}, {"a0": "K"}, {"e": "K"}, {"E1": "K"}, {5: "K"}, {"e1": "X"}, {"e1": "x"}, {"e1": "kk"}, {"e1": 5}, {"e1": None}):
    assert raises(ValueError, attacked, bad, "e4", "white")
for bad in ("i1", "a9", "e", "E4", "", None, 44):
    assert raises(ValueError, attacked, p, bad, "white")
for bad in ("White", "w", None, 1, ""):
    assert raises(ValueError, attacked, p, "e4", bad)''',
    solution=r'''FILES = "abcdefgh"
RANKS = "12345678"


def _square(s):
    return type(s) is str and len(s) == 2 and s[0] in FILES and s[1] in RANKS


def _step(s, df, dr):
    f, r = FILES.index(s[0]) + df, RANKS.index(s[1]) + dr
    if 0 <= f < 8 and 0 <= r < 8:
        return FILES[f] + RANKS[r]
    return None


ROOK = ((1, 0), (-1, 0), (0, 1), (0, -1))
BISHOP = ((1, 1), (1, -1), (-1, 1), (-1, -1))
KNIGHT = ((1, 2), (2, 1), (-1, 2), (-2, 1), (1, -2), (2, -1), (-1, -2), (-2, -1))


def attacked(pieces, square, by):
    if type(pieces) is not dict:
        raise ValueError("pieces must be a dict")
    for sq, piece in pieces.items():
        if not _square(sq) or type(piece) is not str or piece not in tuple("KQRBNPkqrbnp"):
            raise ValueError("bad piece or square")
    if not _square(square):
        raise ValueError("bad square")
    if type(by) is not str or by not in ("white", "black"):
        raise ValueError("by must be white or black")
    white = by == "white"
    for sq, piece in pieces.items():
        if piece.isupper() != white:
            continue
        kind = piece.upper()
        if kind in "RBQ":
            dirs = {"R": ROOK, "B": BISHOP, "Q": ROOK + BISHOP}[kind]
            for df, dr in dirs:
                cur = _step(sq, df, dr)
                while cur is not None:
                    if cur == square:
                        return True
                    if cur in pieces:
                        break
                    cur = _step(cur, df, dr)
        elif kind in "NK":
            for df, dr in (KNIGHT if kind == "N" else ROOK + BISHOP):
                if _step(sq, df, dr) == square:
                    return True
        else:
            forward = 1 if white else -1
            if square in (_step(sq, -1, forward), _step(sq, 1, forward)):
                return True
    return False''',
    explanation=r'''The test asks one flat question: *does any piece of this colour hit this square?* It uses geometry only: rays that stop at the first piece in the way (of either colour, so a blocker is itself attacked but shields what is behind it), fixed offsets for knights and kings, and diagonals for pawns. It never asks whether the attacker is allowed to move, because a piece pinned to its own king **still gives check**.

Two details are the classic traps. A pawn's **attack set differs from its move set**: it attacks the two forward diagonals even when they are empty, and it does not attack straight ahead; that is what check detection needs, and what `pseudo_moves` would get wrong. And the function must not call anything like `legal_moves`: in the war story of the lecture that mutual recursion (is my move legal? does it leave me in check? can the enemy legally capture?) killed a process. Keeping `attacked` flat is what makes the next problem safe.''',
    hints=[
        r'''Use one table of ray directions for R and B, both for Q; offsets for N and K.''',
        r'''A sliding piece attacks every square along the ray up to and including the first occupied square.''',
        r'''A white pawn attacks (file ±1, rank +1); a black pawn (file ±1, rank -1).''',
    ],
),
P(
    slug='pinned-piece-filter', title='Chess: Legal Moves Without Recursion', topic='python-fundamentals', difficulty='advanced', module=L2,
    description='Pseudo-legal moves, simulate each on the board, undo, and keep only those that do not leave your own king attacked, so a pinned piece cannot expose it.',
    related=[
        {'slug': 'square-attacked', 'why': 'The flat attack test this filter relies on.'},
        {'slug': 'lld-chess-moves', 'why': 'How each piece moves.'},
    ],
    statement=r'''A move is **legal** when it is pseudo-legal (matches the piece's geometry and blocking) **and** does not leave your own king attacked. Write:

`legal_moves(pieces, color)`

- `pieces` maps squares (`"a1"` to `"h8"`) to piece letters: `K Q R B N` white (upper case) and `k q r b n` black (lower case). **There are no pawns** in this exercise.
- `color` is `"white"` or `"black"`; that colour has **exactly one king** on the board, otherwise `ValueError("need exactly one king")`.
- Return a **sorted list of strings** such as `"e2e4"` (from-square then to-square), one per legal move of that colour.

Movement: rooks, bishops and queens slide along their lines and stop **before** a friendly piece, or **on** the first enemy piece (a capture); knights jump to the 8 L-squares and kings step to the 8 adjacent squares, each not onto a friendly piece. (No castling.)

A move is **illegal** if, after making it on a copy of the position, an enemy piece attacks your king (attacks follow the same geometry, including through the square the moved piece left). A king may not move onto an attacked square. A **pinned** piece may only move along the pin line, and capturing the pinning piece is allowed.

`ValueError` when `pieces` is not a dict, a key is not a square, a value is not one of `KQRBNkqrbn`, or `color` is not `"white"`/`"black"`. The position is **not** modified.

**Example**

```python
pieces = {"e1": "K", "e2": "R", "e8": "r"}
legal_moves(pieces, "white")
# the rook on e2 is pinned: it may move only along the e-file,
# and the king may not step onto the e-file or any attacked square
```''',
    starter=r'''def legal_moves(pieces, color):
    ...''',
    tests=r'''def raises(error, call, *args):
    try:
        call(*args)
    except error:
        return True
    except Exception:
        return False
    return False

lone = {"e1": "K", "a8": "k"}
assert legal_moves(lone, "white") == ["e1d1", "e1d2", "e1e2", "e1f1", "e1f2"]
assert legal_moves(lone, "black") == ["a8a7", "a8b7", "a8b8"]
pin = {"e1": "K", "e2": "R", "e8": "r", "a8": "k"}
white = legal_moves(pin, "white")
assert "e2e8" in white and "e2e3" in white and "e2e7" in white
assert "e2d2" not in white and "e2f2" not in white and "e2a2" not in white and "e2h2" not in white
assert "e1e2" not in white
assert "e1d1" in white and "e1f1" in white and "e1d2" in white and "e1f2" in white
assert white == sorted(white) and len(white) == len(set(white))
assert sorted(m for m in white if m.startswith("e2")) == ["e2e3", "e2e4", "e2e5", "e2e6", "e2e7", "e2e8"]
check = {"e1": "K", "e8": "r", "a8": "k", "b2": "R"}
cm = legal_moves(check, "white")
assert "b2e2" in cm and "b2b8" not in cm and "b2b3" not in cm and "b2a2" not in cm
assert "e1e2" not in cm and "e1d1" in cm and "e1f1" in cm and "e1d2" in cm
bish = {"e1": "K", "d2": "B", "b4": "b", "h8": "k"}
bm = legal_moves(bish, "white")
assert sorted(m for m in bm if m.startswith("d2")) == ["d2b4", "d2c3"]
assert "e1e2" in bm and "e1f2" in bm and "e1d1" in bm and "e1f1" in bm
knight = {"e1": "K", "e2": "N", "e8": "r", "h8": "k"}
km = legal_moves(knight, "white")
assert not any(m.startswith("e2") for m in km)
assert sorted(km) == ["e1d1", "e1d2", "e1f1", "e1f2"]
mate = {"a1": "K", "b8": "r", "h2": "r", "h8": "k"}
assert legal_moves(mate, "white") == []
capture_checker = {"e1": "K", "e4": "r", "h4": "R", "a8": "k"}
cc = legal_moves(capture_checker, "white")
assert "h4e4" in cc and "e1e4" not in cc and "e1e2" not in cc
assert "e1d1" in cc and "e1f1" in cc
own = {"a1": "R", "a2": "N", "h8": "K", "a8": "k"}
om = legal_moves(own, "white")
assert not any(m == "a1a2" for m in om) and "a1b1" in om and "a1h1" in om and "a1a1" not in om
qn = {"d1": "Q", "d8": "k", "d5": "q", "g1": "K"}
qm = legal_moves(qn, "white")
assert "d1d5" in qm and "d1d6" not in qm and "d1c1" in qm and "d1d4" in qm
qb = {"d1": "Q", "d3": "q", "h1": "K", "h8": "k"}
assert "d1d3" in legal_moves(qb, "white") and "d1d4" not in legal_moves(qb, "white")
edge = {"h1": "K", "a8": "k"}
assert legal_moves(edge, "white") == ["h1g1", "h1g2", "h1h2"]
kk = {"e4": "K", "e6": "k"}
assert legal_moves({"e1": "K", "e2": "r", "e8": "r", "a8": "k"}, "white") == ["e1d1", "e1f1"]
nk = legal_moves({"d4": "N", "h1": "K", "a8": "k"}, "white")
assert sorted(m for m in nk if m.startswith("d4")) == ["d4b3", "d4b5", "d4c2", "d4c6", "d4e2", "d4e6", "d4f3", "d4f5"]
assert legal_moves(kk, "white") == ["e4d3", "e4d4", "e4e3", "e4f3", "e4f4"]
assert legal_moves(kk, "black") == ["e6d6", "e6d7", "e6e7", "e6f6", "e6f7"]
orig = {"e1": "K", "e2": "R", "e8": "r", "a8": "k"}
legal_moves(orig, "white")
legal_moves(orig, "black")
assert orig == {"e1": "K", "e2": "R", "e8": "r", "a8": "k"}
for bad in ({"e1": "K", "d1": "K"}, {"a8": "k"}, {}):
    assert raises(ValueError, legal_moves, bad, "white")
assert raises(ValueError, legal_moves, {"e1": "K", "d1": "K", "a8": "k"}, "white")
for bad in (None, [], "e1", [("e1", "K")]):
    assert raises(ValueError, legal_moves, bad, "white")
for bad in ({"i1": "K", "a8": "k"}, {"e1": "P", "a8": "k"}, {"e1": "K", "a8": "x"}, {"e1": "K", "a8": 5}, {"e1": "K", 8: "k"}):
    assert raises(ValueError, legal_moves, bad, "white")
for bad in ("White", "w", None, 1):
    assert raises(ValueError, legal_moves, lone, bad)''',
    solution=r'''FILES = "abcdefgh"
RANKS = "12345678"
ROOK = ((1, 0), (-1, 0), (0, 1), (0, -1))
BISHOP = ((1, 1), (1, -1), (-1, 1), (-1, -1))
KNIGHT = ((1, 2), (2, 1), (-1, 2), (-2, 1), (1, -2), (2, -1), (-1, -2), (-2, -1))


def _square(s):
    return type(s) is str and len(s) == 2 and s[0] in FILES and s[1] in RANKS


def _step(s, df, dr):
    f, r = FILES.index(s[0]) + df, RANKS.index(s[1]) + dr
    if 0 <= f < 8 and 0 <= r < 8:
        return FILES[f] + RANKS[r]
    return None


def _targets(pieces, sq):
    """Squares a piece reaches by geometry, never onto a friendly piece."""
    piece = pieces[sq]
    kind = piece.upper()
    out = []
    if kind in "RBQ":
        dirs = {"R": ROOK, "B": BISHOP, "Q": ROOK + BISHOP}[kind]
        for df, dr in dirs:
            cur = _step(sq, df, dr)
            while cur is not None:
                out.append(cur)
                if cur in pieces:
                    break
                cur = _step(cur, df, dr)
    else:
        for df, dr in (KNIGHT if kind == "N" else ROOK + BISHOP):
            cur = _step(sq, df, dr)
            if cur is not None:
                out.append(cur)
    return [t for t in out if t not in pieces or pieces[t].isupper() != piece.isupper()]


def _attacked(pieces, square, white):
    for sq, piece in pieces.items():
        if piece.isupper() == white and square in _targets(pieces, sq):
            return True
    return False


def legal_moves(pieces, color):
    if type(pieces) is not dict:
        raise ValueError("pieces must be a dict")
    for sq, piece in pieces.items():
        if not _square(sq) or type(piece) is not str or piece not in tuple("KQRBNkqrbn"):
            raise ValueError("bad piece or square")
    if type(color) is not str or color not in ("white", "black"):
        raise ValueError("color must be white or black")
    white = color == "white"
    kings = [sq for sq, p in pieces.items() if p == ("K" if white else "k")]
    if len(kings) != 1:
        raise ValueError("need exactly one king")
    moves = []
    for sq in sorted(pieces):
        if pieces[sq].isupper() != white:
            continue
        for dst in _targets(pieces, sq):
            board = dict(pieces)
            board[dst] = board.pop(sq)
            king = dst if pieces[sq].upper() == "K" else kings[0]
            if not _attacked(board, king, not white):
                moves.append(sq + dst)
    return sorted(moves)''',
    explanation=r'''Legal moves are produced in two flat steps. First every piece's **pseudo-legal** targets from pure geometry. Then each candidate is **simulated on a copy** (move the piece, removing any captured piece), and one attack test asks whether the mover's king is attacked in the new position; if so the move is discarded. Because the check test uses geometry only (a piece pinned to *its* king still attacks), the filter never calls `legal_moves` again: no recursion, no stack overflow.

That single test handles every case without special code: a **pinned** piece may only move along the pin line (any other move exposes the king), a king cannot step onto an attacked square (including squares an enemy slider covers *through* the square the king just left), and when you are in check only moves that capture the checker, block it, or move the king survive. Working on a copy keeps the caller's position untouched; on a shared board you would apply and undo inside `try/finally` instead.''',
    hints=[
        r'''Generate pseudo-legal targets first: sliders stop before friends and on the first enemy.''',
        r'''For each candidate make the move on a copy of the dictionary, find where your king is (it moves if the king moves), and ask whether an enemy attacks that square.''',
        r'''The attack test must use geometry only and must not call `legal_moves`.''',
    ],
),
]
