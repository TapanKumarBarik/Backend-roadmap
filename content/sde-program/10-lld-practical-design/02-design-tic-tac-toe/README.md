# Design Tic-Tac-Toe

<!-- hero: lld -->
**Track 10: LLD: Practical Software Engineering and Design · Lecture 121 of 182 · Day 135** · Prerequisites: [How to Approach Design Problems: Design a Pen](../01-how-to-approach-design-problems-design-a-pen/README.md).

> **Shared workbook** [Objects, games and parking · PDF](/notes/sde-program/10-lld-practical-design/01-how-to-approach-design-problems-design-a-pen.pdf) · See case 02, “Which lines can the last move change?”.

> [!sixty]
> 1. **Rule.** A win here fills a whole row, column or long diagonal.
> 2. **Counter.** X contributes +1 and O contributes −1.
> 3. **Strategy.** Keep line detection separate from legal move checks.
> 4. **Watch for this.** Counters alone cannot detect an occupied cell. Counting a repeated move twice can manufacture a win.
> 5. **Try it.** Count only the lines crossing the last square. This strategy assumes the game has already validated each move.

## Roadmap

A player puts X in the bottom-right corner. The game needs to decide whether that move wins on a board that might be a thousand squares wide. Which parts of the board could possibly have changed?

After this lecture you will be able to do four things.

- Map a cell to its lines.
- Derive the signed win test.
- Account for board storage.
- Recognize when connect-k needs a new rule.

> [!key] Signed row, column and diagonal totals detect a full-line win in constant time after a legal move. The board still owns occupancy.

## Full lessons and diagrams

- [Tic-Tac-Toe with O(1) Win Detection](../../../lld/14-tic-tac-toe-and-chess/01-tic-tac-toe-o1-win/README.md)
- [Strategy](../../../lld/25-design-patterns-one-at-a-time/15-strategy/README.md)

## Which lines can the last move change?

Agree on an n by n board, two alternating players and no overwrites. A direct scan of the last move’s row and column can inspect up to n cells each. The two long diagonals are candidates only when the move lies on them. Store a signed sum for each line instead. A total of n requires n copies of X. Even one empty square or O makes that total impossible.

![Only the three X marks contribute to the main diagonal.](images/case.svg)

*Only the three X marks contribute to the main diagonal.*

### By hand

| Move | Cell | Main diagonal sum |
| --- | --- | --- |
| X | 0 | 1 |
| O | 1 | 1 |
| X | 4 | 2 |
| O | 2 | 2 |
| X | 8 | 3 |

Cell 4 lies on two diagonals. How many counters must it update?

<details><summary>Check your reasoning</summary>

Four. Row 1, column 1, the main diagonal and the other diagonal. Use two independent checks, since an else branch would skip one.

</details>

### How it works

Use zero-based row r and column c. Store row totals at r, columns at n + c, and diagonals at 2n and 2n + 1. Test r = c and r + c = n − 1. Updating at most four counters takes O(1) time. The 2n + 2 counters use O(n) space. A dense board for checking occupied cells still needs O(n²) space.

### Run the example

Count only the lines crossing the last square. This strategy assumes the game has already validated each move.

````carousel

```python
class Lines:
    def __init__(self, n):
        self.n = n
        self.totals = [0] * (2 * n + 2)

    def add(self, r, c, sign):
        n = self.n
        keys = [r, n + c]
        if r == c:
            keys.append(2 * n)
        if r + c == n - 1:
            keys.append(2 * n + 1)
        for key in keys:
            self.totals[key] += sign
        return any(abs(self.totals[k]) == n for k in keys)

lines = Lines(3)
for i, cell in enumerate([0, 1, 4, 2, 8]):
    won = lines.add(cell // 3, cell % 3, 1 if i % 2 == 0 else -1)
    print(cell, lines.totals[6], "win" if won else "play")
```

```text
0 1 play
1 1 play
4 2 play
2 2 play
8 3 win
```

<!-- slide -->

```javascript
class Lines {
  constructor(n) {
    this.n = n;
    this.totals = Array(2 * n + 2).fill(0);
  }
  add(r, c, sign) {
    const n = this.n;
    const keys = [r, n + c];
    if (r === c) keys.push(2 * n);
    if (r + c === n - 1) keys.push(2 * n + 1);
    for (const k of keys) this.totals[k] += sign;
    return keys.some(k => Math.abs(this.totals[k]) === n);
  }
}

const lines = new Lines(3);
[0, 1, 4, 2, 8].forEach((cell, i) => {
  const won = lines.add(Math.floor(cell / 3), cell % 3, i % 2 ? -1 : 1);
  console.log(cell, lines.totals[6], won ? "win" : "play");
});
```

```text
0 1 play
1 1 play
4 2 play
2 2 play
8 3 win
```

````

> [!pitfall] Counters alone cannot detect an occupied cell. Counting a repeated move twice can manufacture a win.

## Practice

Could these totals detect three consecutive X marks on a five-wide board?

<details><summary>Reveal the answer</summary>

No. X, blank, X, blank, X has total three but no consecutive triple. A connect-k strategy must track adjacency, for example by scanning outward from the last move in four directions.

</details>

## Project

Generalize the example to n = 5. Trace a center move, a corner and a non-diagonal edge. Verify that each changes four, three and two counters respectively.

## Interview questions

> [!interview] Why can the game ignore all other lines?
> Before a legal move the game is still running and no line has won. Every line that misses the new square has exactly its previous cells. Only lines through that square can newly win.

## Quiz

- [LLD: Tic-Tac-Toe win strategy](/practice/quiz/lld-tic-tac-toe-win-strategy/)

## Glossary and cheat sheet

- **Rule** — A win here fills a whole row, column or long diagonal.
- **Counter** — X contributes +1 and O contributes −1.
- **Strategy** — Keep line detection separate from legal move checks.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Tic-Tac-Toe | Intermediate | [Solve it now](/practice/code/lld-tic-tac-toe/) |
| Pluggable Win Rule: Connect-K Around the Last Move | Intermediate | [Solve it now](/practice/code/connect-k-win/) |

## Go deeper on the site

- [Track 10 study routes](../README.md)
- [Low-level design library](../../../lld/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Tic-Tac-Toe with O(1) Win Detection](../../../lld/14-tic-tac-toe-and-chess/01-tic-tac-toe-o1-win/README.md).

## Next

Previous: [How to Approach Design Problems: Design a Pen](../01-how-to-approach-design-problems-design-a-pen/README.md) · Next: [Code Tic-Tac-Toe](../03-code-tic-tac-toe/README.md) · Track overview: [Track: LLD: Practical Software Engineering and Design](../README.md)
