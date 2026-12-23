# Code Tic-Tac-Toe

<!-- hero: lld -->
**Track 10: LLD: Practical Software Engineering and Design · Lecture 122 of 182 · Day 136** · Prerequisites: [Design Tic-Tac-Toe](../02-design-tic-tac-toe/README.md).

> **Shared workbook** [Objects, games and parking · PDF](/notes/sde-program/10-lld-practical-design/01-how-to-approach-design-problems-design-a-pen.pdf) · See case 03, “Reject a move without losing a turn”.

> [!sixty]
> 1. **State.** Track occupied cells, remaining moves, turn and completion.
> 2. **Guard.** Reject every illegal move before changing the board.
> 3. **Priority.** Check for a win before declaring a full board drawn.
> 4. **Watch for this.** Rejecting a repeat is different from replaying the first reply. An online game needs a request ID if retries must receive their original result.
> 5. **Try it.** Enter X or O followed by a cell from 0 to 8. Try a repeat, a wrong turn and a move after the win.

## Roadmap

An O player taps a taken square. Their next tap should still place O. A later tap arrives after X has won. Build one object that owns both decisions and returns a message the interface can print.

After this lecture you will be able to do four things.

- Parse a move.
- Reject an occupied square.
- Handle a winning ninth move.
- Test a completed game.

> [!key] Build a two-player game that rejects illegal moves without switching turns and checks a winning final move before announcing a draw.

## Full lessons and diagrams

- [Tic-Tac-Toe with O(1) Win Detection](../../../lld/14-tic-tac-toe-and-chess/01-tic-tac-toe-o1-win/README.md)
- [State](../../../lld/25-design-patterns-one-at-a-time/19-state/README.md)

## Reject a move without losing a turn

Number cells 0 to 8 in row order. A command carries a mark and a cell. The controller parses a single digit, verifies the current player and checks occupancy. The game then writes the mark, updates the counters from the design lecture and either finishes or switches the turn. Every early return leaves all fields unchanged.

![O keeps the turn after an occupied-cell attempt.](images/case.svg)

*O keeps the turn after an occupied-cell attempt.*

### By hand

| Command | Reply | Reason |
| --- | --- | --- |
| X 0 | O next | First legal move |
| O 0 | occupied | Cell belongs to X |
| O 1 | X next | O kept the turn |
| O 3 | wrong turn | X must move |

After these inputs, what do X 4, O 2, X 8 and O 5 return?

<details><summary>Check your reasoning</summary>

O next, X next, X wins, finished. The attempted O 5 must leave the completed X diagonal intact.

</details>

### How it works

The same turn rule applies after parsing errors and occupied squares. Keep the board as evidence and the sums as derived state. To debug, rebuild the sums from the board and compare them after each accepted move. The fixed board has eight counters. The approach still does constant work per legal move as the board dimension grows.

### Run the example

Enter X or O followed by a cell from 0 to 8. Try a repeat, a wrong turn and a move after the win.

````carousel

```python
class Game:
    def __init__(self):
        self.cells = ["."] * 9
        self.sums = [0] * 8
        self.turn = "X"
        self.left = 9
        self.done = False

    def command(self, line):
        parts = line.split()
        if self.done:
            return "finished"
        if len(parts) != 2 or parts[1] not in list("012345678"):
            return "invalid"
        mark, cell = parts[0], int(parts[1])
        if mark != self.turn:
            return "wrong turn"
        if self.cells[cell] != ".":
            return "occupied"
        r, c = divmod(cell, 3)
        keys = [r, 3 + c]
        if r == c:
            keys.append(6)
        if r + c == 2:
            keys.append(7)
        self.cells[cell] = mark
        self.left -= 1
        for k in keys:
            self.sums[k] += 1 if mark == "X" else -1
        won = any(abs(self.sums[k]) == 3 for k in keys)
        if won or not self.left:
            self.done = True
            return mark + " wins" if won else "draw"
        self.turn = "O" if mark == "X" else "X"
        return self.turn + " next"

game = Game()
for line in ["X 0", "O 0", "O 1", "O 3", "X 4", "O 2", "X 8", "O 5"]:
    print(game.command(line))
```

```text
O next
occupied
X next
wrong turn
O next
X next
X wins
finished
```

<!-- slide -->

```javascript
class Game {
  cells = Array(9).fill(".");
  sums = Array(8).fill(0);
  turn = "X";
  left = 9;
  done = false;

  command(line) {
    const parts = line.trim().split(/\s+/);
    if (this.done) return "finished";
    if (parts.length !== 2 || !/^[0-8]$/.test(parts[1])) return "invalid";
    const [mark, value] = parts;
    const cell = Number(value);
    if (mark !== this.turn) return "wrong turn";
    if (this.cells[cell] !== ".") return "occupied";
    const r = Math.floor(cell / 3), c = cell % 3;
    const keys = [r, 3 + c];
    if (r === c) keys.push(6);
    if (r + c === 2) keys.push(7);
    this.cells[cell] = mark;
    this.left--;
    for (const k of keys) this.sums[k] += mark === "X" ? 1 : -1;
    const won = keys.some(k => Math.abs(this.sums[k]) === 3);
    if (won || !this.left) {
      this.done = true;
      return won ? mark + " wins" : "draw";
    }
    this.turn = mark === "X" ? "O" : "X";
    return this.turn + " next";
  }
}

const game = new Game();
for (const line of ["X 0", "O 0", "O 1", "O 3", "X 4", "O 2", "X 8", "O 5"]) {
  console.log(game.command(line));
}
```

```text
O next
occupied
X next
wrong turn
O next
X next
X wins
finished
```

````

### Try your own commands

[Download the game command-line lab · ZIP](/downloads/lld-practical/game.zip). Extract the files and run `python game.py` or `node game.cjs`. Type one command per line. The README includes input files and expected results. Restart to reset the in-memory session.

> [!pitfall] Rejecting a repeat is different from replaying the first reply. An online game needs a request ID if retries must receive their original result.

## Practice

Does the last empty cell always produce a draw?

<details><summary>Reveal the answer</summary>

No. Try X 0, O 1, X 2, O 3, X 4, O 5, X 7, O 6, X 8. The ninth move fills the board and completes the main diagonal. X wins.

</details>

## Project

Add a BOARD command that prints three rows without advancing the turn. Replay an occupied-cell attempt and compare the full board before and after it.

## Interview questions

> [!interview] What would you store for undo?
> Save accepted moves in order. Undo clears one cell, subtracts its contribution from each affected line, restores the player and increases the free count. Reopen the game if that move ended it.

## Quiz

- [Design patterns: State](/practice/quiz/lld-pattern-state/)
- [LLD: Tic-Tac-Toe win strategy](/practice/quiz/lld-tic-tac-toe-win-strategy/)

## Glossary and cheat sheet

- **State** — Track occupied cells, remaining moves, turn and completion.
- **Guard** — Reject every illegal move before changing the board.
- **Priority** — Check for a win before declaring a full board drawn.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Game: Turns, Status and Retried Moves | Intermediate | [Solve it now](/practice/code/game-turns-and-retries/) |
| State: A Turnstile Whose Behaviour Lives in State Objects | Intermediate | [Solve it now](/practice/code/state-turnstile-objects/) |

## Go deeper on the site

- [Track 10 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Tic-Tac-Toe with O(1) Win Detection](../../../lld/14-tic-tac-toe-and-chess/01-tic-tac-toe-o1-win/README.md).

## Next

Previous: [Design Tic-Tac-Toe](../02-design-tic-tac-toe/README.md) · Next: [Design a Parking Lot](../04-design-a-parking-lot/README.md) · Track overview: [Track: LLD: Practical Software Engineering and Design](../README.md)
