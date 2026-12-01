> **Track:** [39 · Beginner Warm-Up Games](../README.md) · **Part 1 of 2**

# 39.1 · Snake & Ladder

> **Prerequisites:** [01 · Classes & Objects](../01-classes-objects-and-oop-building-blocks/README.md)  
> **Reading time:** ~20 minutes

```mermaid
classDiagram
    class Game {
        +Board board
        +Dice dice
        +deque~Player~ players
        +play() Player
    }
    class Board {
        +int size
        +dict~int, int~ jumps
        +resolve(pos) int
    }
    Game --> Board
    Game --> Dice
    Game --> Player
```

## Python Implementation

```python
from collections import deque
from dataclasses import dataclass
import random


@dataclass
class Player:
    name: str
    pos: int = 0


class Dice:
    def __init__(self, count: int = 1) -> None:
        self.count = count

    def roll(self) -> int:
        return sum(random.randint(1, 6) for _ in range(self.count))


class Board:
    def __init__(self, size: int = 100, jumps: dict[int, int] | None = None) -> None:
        self.size = size
        self.jumps = jumps or {}

    def next_pos(self, pos: int, step: int) -> int:
        nxt = pos + step
        if nxt > self.size:
            return pos
        return self.jumps.get(nxt, nxt)


class SnakeLadderGame:
    def __init__(self, board: Board, dice: Dice, names: list[str]) -> None:
        self.board = board
        self.dice = dice
        self.players = deque(Player(n) for n in names)

    def play(self) -> Player:
        while True:
            p = self.players.popleft()
            p.pos = self.board.next_pos(p.pos, self.dice.roll())
            if p.pos == self.board.size:
                return p
            self.players.append(p)
```

## C# Implementation

```csharp
using System;
using System.Collections.Generic;

public sealed class Board
{
    public int Size { get; }
    private readonly IReadOnlyDictionary<int, int> _jumps;
    public Board(int size, IReadOnlyDictionary<int, int> jumps) => (Size, _jumps) = (size, jumps);
    public int Move(int pos, int roll) => pos + roll > Size ? pos : _jumps.GetValueOrDefault(pos + roll, pos + roll);
}
```

## Interview Follow-Ups
1. **How do you prevent cycles if a snake tail lands on a ladder base?**
   <details><summary>Show Answer</summary>Validate `jumps` at `Board` construction time (reject any cycle or chain) or resolve with a `while nxt in jumps` loop guarded by a `visited` set.</details>

---

**Next:** [39.2 · Deck of Cards](../02-deck-of-cards/README.md)
