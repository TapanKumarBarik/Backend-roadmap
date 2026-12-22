> **Track:** [39 · Beginner Warm-Up Games](../README.md) · **Part 1 of 2**

# 39.1 · Snake & Ladder

> **Prerequisites:** [01 · Classes & Objects](../../01-classes-objects-and-oop-building-blocks/README.md)  
> **Reading time:** ~25 minutes

> [!TIP]
> **Golden Rule:** Model snakes and ladders as a single **validated `jumps: dict[int, int]`** on `Board`—never as two separate classes—and validate at construction time that no jump forms a cycle, exceeds board bounds, or lands on tile `1` or `size`.

> [!sixty]
> 1. The board is just a **dict of jumps**: a square to where it sends you (ladders go up, snakes go down).
> 2. The game owns whose turn it is; it moves the current player and then advances the turn.
> 3. Apply the jump **after** the move, and only once (no chain of jumps unless you decide so).
> 4. Exact finish: a roll that overshoots the last square leaves the player where they are.
> 5. After a win, further moves return `game over`.

---

## A puzzle: two players, two jumps and a roll that overshoots

A 20-square board has a ladder `4 to 14` and a snake `17 to 7`. Ann and Bob take eight turns with fixed rolls. A separate 10-square game needs an exact finish. What happens?

```python
class Game:
    def __init__(self, size, jumps, players):
        self.size, self.jumps = size, jumps
        self.pos = {p: 0 for p in players}
        self.order = list(players)
        self.turn = 0
        self.winner = None

    def move(self, roll):
        if self.winner:
            return "game over"
        p = self.order[self.turn % len(self.order)]
        target = self.pos[p] + roll
        if target > self.size:
            result = f"{p} stays at {self.pos[p]}"        # exact finish required
        else:
            target = self.jumps.get(target, target)
            self.pos[p] = target
            result = f"{p} -> {target}"
            if target == self.size:
                self.winner = p
        self.turn += 1
        return result


g = Game(20, {4: 14, 17: 7}, ["ann", "bob"])
for roll in (4, 6, 3, 5, 6, 6, 5, 1):
    print(g.move(roll))
print(g.pos)
g2 = Game(10, {}, ["ann"])
print(g2.move(6), g2.move(6), g2.move(4), g2.move(1), g2.winner)
```

<details>
<summary>Answer</summary>

```text
ann -> 14
bob -> 6
ann -> 7
bob -> 11
ann -> 13
bob -> 7
ann -> 18
bob -> 8
{'ann': 18, 'bob': 8}
ann -> 6 ann stays at 6 ann -> 10 game over ann
```

Ann rolls 4 and the ladder lifts her to 14. Bob rolls 6 and lands on 6. Ann rolls 3 to 17 and the snake drops her to 7. Bob rolls 5 and goes to 11, Ann 6 to 13, Bob 6 to 17 and down to 7, Ann 5 to 18, Bob 1 to 8. The final positions are `{'ann': 18, 'bob': 8}`. In the small game Ann reaches 6, then a 6 would pass 10 so she **stays at 6**, then a 4 lands exactly on 10 and wins; a further move says `game over`.

</details>

---

---

## Why Naive Implementations Break in Production

### The "Infinite Loop & Unfair Dice" Incident

During a live multiplayer casual-gaming tournament (50,000+ concurrent casual rooms), a newly deployed Snake & Ladder microservice caused **100% CPU spikes and frozen match workers**:

1. **The Bug:** A content designer uploaded a custom board JSON where a snake at tile `42 -> 18` landed on a ladder at `18 -> 42`. Because the naive `Board` resolved jumps in a `while pos in jumps:` loop without cycle detection, the first player to hit tile `42` trapped the game-loop worker in an infinite `while` loop, starving the entire async event loop.
2. **Secondary Bug:** `SnakeLadderGame.play()` had no `max_turns` circuit breaker and hardcoded `random.randint(1, 6)` instead of injecting a `Dice` interface, making deterministic unit testing impossible and allowing malicious or buggy board configs to hang workers indefinitely.
3. **The Verified Fix:**
   - Validate all `jumps` in `Board.__init__` / `Board` constructor: reject out-of-bounds endpoints (`<= 0` or `> size`), self-loops (`start == end`), start on `size`, and cycles/chains (or flatten chains safely with a `visited` set).
   - Inject `Dice` as a `Protocol` / `IDice` interface so production uses cryptographic/PRNG dice while tests inject a deterministic `FixedDice`.
   - Enforce a `max_turns` safeguard in `play()` so a malformed state raises a clear `GameStalledError` instead of hanging a server thread.

| Dimension | Naive Approach | Production-Grade LLD |
| :--- | :--- | :--- |
| **Snakes & Ladders** | Separate `Snake` and `Ladder` lists scanned in $O(N)$ per move | Single `jumps` hash map with $O(1)$ lookup + construction-time validation |
| **Cycle Protection** | Unchecked `while` loop or single-hop silent bug | Graph cycle detection (`visited` set) at `Board` construction |
| **Dice Coupling** | Hardcoded `random.randint(1, 6)` inside `play()` | Injected `Dice` / `IDice` dependency (testable with `FixedDice`) |
| **Overshoot Rule** | Silent out-of-bounds crash or negative array index | Explicit `exact_win` rule: stay on `pos` if `pos + roll > size` |
| **Turn Queue** | Index counter `turn = (turn + 1) % n` with fragile removals | `collections.deque` / `Queue<Player>` for $O(1)$ rotation |

---

## Architecture & Turn Flow

**Step 1: Roll & Jump Resolution**

```mermaid
flowchart TD
    P["Player (Deque Head)"] -->|"1. roll()"| D["IDice / Dice"]
    D -->|"roll: int"| B["Board.next_pos(pos, roll)"]
    B -->|"pos + roll > size"| STAY["Stay at pos"]
    B -->|"pos + roll <= size"| J(["In jumps?"])
    J -->|"Yes (Snake/Ladder)"| JMP["Resolve jump target"]
    J -->|"No"| NORM["Land on pos + roll"]

    style P fill:#1e3a5f,stroke:#60a5fa,color:#f8fafc
    style D fill:#312e81,stroke:#a78bfa,color:#f8fafc
    style B fill:#065f46,stroke:#34d399,color:#f8fafc
    style STAY fill:#78350f,stroke:#fbbf24,color:#f8fafc
```

**Step 2: Win Check & Requeue**

```mermaid
flowchart TD
    POS["Updated pos"] --> WIN(["pos == size?"])
    WIN -->|"Yes"| WINNER["Return Winner!"]
    WIN -->|"No"| REQUEUE["Enqueue Player"]

    style WINNER fill:#14532d,stroke:#4ade80,color:#f8fafc
```

**Step 1: Dequeue Player & Roll Dice**

```mermaid
sequenceDiagram
    autonumber
    participant Game as SnakeLadderGame
    participant Queue as Deque~Player~
    participant Dice as IDice

    Game->>Queue: popleft() -> player
    Game->>Dice: roll()
    Dice-->>Game: steps (e.g., 4)
```

**Step 2: Board Move Resolution**

```mermaid
sequenceDiagram
    autonumber
    participant Game as SnakeLadderGame
    participant Board as Board

    Game->>Board: next_pos(player.pos, 4)
    alt Overshoots Board.size
        Board-->>Game: player.pos (unchanged)
    else Lands on Snake/Ladder
        Board-->>Game: jumps[nxt]
    else Normal Tile
        Board-->>Game: nxt
    end
```

**Step 3: Win Check & Turn End**

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant Game as SnakeLadderGame

    Client->>Game: play() [loop turns < max_turns]
    alt player.pos == Board.size
        Game-->>Client: Winner(player)
    else Continue
        Note over Game: Re-enqueue player to Deque
    end
```

---

## Full Production Implementation (Python & C#)

### Python (`3.12+`)

```python
from __future__ import annotations

from collections import deque
from dataclasses import dataclass
import random
from typing import Protocol


class Dice(Protocol):
    def roll(self) -> int: ...


class StandardDice:
    def __init__(self, count: int = 1, sides: int = 6, rng: random.Random | None = None) -> None:
        if count < 1 or sides < 2:
            raise ValueError("count must be >= 1 and sides >= 2")
        self._count = count
        self._sides = sides
        self._rng = rng or random.Random()

    def roll(self) -> int:
        return sum(self._rng.randint(1, self._sides) for _ in range(self._count))


class FixedDice:
    """Deterministic dice for unit tests."""

    def __init__(self, rolls: list[int]) -> None:
        if not rolls:
            raise ValueError("rolls cannot be empty")
        self._rolls = deque(rolls)

    def roll(self) -> int:
        val = self._rolls.popleft()
        self._rolls.append(val)
        return val


@dataclass
class Player:
    name: str
    pos: int = 0


class Board:
    def __init__(self, size: int = 100, jumps: dict[int, int] | None = None) -> None:
        if size < 2:
            raise ValueError("Board size must be >= 2")
        self.size = size
        self.jumps = dict(jumps or {})
        self._validate_jumps()

    def _validate_jumps(self) -> None:
        for start, end in self.jumps.items():
            if start <= 0 or start >= self.size:
                raise ValueError(f"Jump start {start} must be in [1, {self.size - 1}]")
            if end <= 0 or end > self.size:
                raise ValueError(f"Jump end {end} must be in [1, {self.size}]")
            if start == end:
                raise ValueError(f"Self-loop jump at tile {start}")

        # Detect cycles across chained jumps
        for start in self.jumps:
            visited: set[int] = set()
            curr = start
            while curr in self.jumps:
                if curr in visited:
                    raise ValueError(f"Cycle detected in jumps starting at {start}")
                visited.add(curr)
                curr = self.jumps[curr]

    def next_pos(self, pos: int, step: int) -> int:
        if step < 0:
            raise ValueError("step must be non-negative")
        nxt = pos + step
        if nxt > self.size:
            return pos
        # Resolve single or chained jumps safely (guaranteed acyclic)
        while nxt in self.jumps:
            nxt = self.jumps[nxt]
        return nxt


class GameStalledError(RuntimeError):
    pass


class SnakeLadderGame:
    def __init__(
        self,
        board: Board,
        dice: Dice,
        names: list[str],
        max_turns: int = 10_000,
    ) -> None:
        if not names:
            raise ValueError("At least one player is required")
        self.board = board
        self.dice = dice
        self.players: deque[Player] = deque(Player(n) for n in names)
        self.max_turns = max_turns

    def play(self) -> Player:
        for _ in range(self.max_turns):
            player = self.players.popleft()
            player.pos = self.board.next_pos(player.pos, self.dice.roll())
            if player.pos == self.board.size:
                return player
            self.players.append(player)
        raise GameStalledError(f"No winner within {self.max_turns} turns")


if __name__ == "__main__":
    board = Board(size=20, jumps={3: 14, 17: 5})
    game = SnakeLadderGame(board, FixedDice([3, 2, 6]), ["Alice", "Bob"])
    winner = game.play()
    print(f"Winner: {winner.name} at tile {winner.pos}")
```

### C# (`12 / .NET 8+`)

```csharp
using System;
using System.Collections.Generic;

public interface IDice
{
    int Roll();
}

public sealed class StandardDice : IDice
{
    private readonly int _count;
    private readonly int _sides;
    private readonly Random _rng;

    public StandardDice(int count = 1, int sides = 6, Random? rng = null)
    {
        if (count < 1 || sides < 2)
            throw new ArgumentOutOfRangeException(nameof(count), "count >= 1 and sides >= 2 required.");
        _count = count;
        _sides = sides;
        _rng = rng ?? Random.Shared;
    }

    public int Roll()
    {
        int total = 0;
        for (int i = 0; i < _count; i++)
            total += _rng.Next(1, _sides + 1);
        return total;
    }
}

public sealed class Player
{
    public string Name { get; }
    public int Position { get; set; }

    public Player(string name)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(name);
        Name = name;
    }
}

public sealed class Board
{
    public int Size { get; }
    private readonly IReadOnlyDictionary<int, int> _jumps;

    public Board(int size, IReadOnlyDictionary<int, int> jumps)
    {
        if (size < 2) throw new ArgumentOutOfRangeException(nameof(size));
        Size = size;
        _jumps = new Dictionary<int, int>(jumps);
        ValidateJumps();
    }

    private void ValidateJumps()
    {
        foreach (var (start, end) in _jumps)
        {
            if (start <= 0 || start >= Size)
                throw new ArgumentException($"Jump start {start} out of range [1, {Size - 1}].");
            if (end <= 0 || end > Size)
                throw new ArgumentException($"Jump end {end} out of range [1, {Size}].");
            if (start == end)
                throw new ArgumentException($"Self-loop at tile {start}.");
        }

        foreach (int start in _jumps.Keys)
        {
            var visited = new HashSet<int>();
            int curr = start;
            while (_jumps.TryGetValue(curr, out int next))
            {
                if (!visited.Add(curr))
                    throw new InvalidOperationException($"Cycle detected in jumps starting at {start}.");
                curr = next;
            }
        }
    }

    public int Move(int pos, int roll)
    {
        if (roll < 0) throw new ArgumentOutOfRangeException(nameof(roll));
        int next = pos + roll;
        if (next > Size) return pos;
        while (_jumps.TryGetValue(next, out int jumped))
            next = jumped;
        return next;
    }
}

public sealed class SnakeLadderGame
{
    private readonly Board _board;
    private readonly IDice _dice;
    private readonly Queue<Player> _players;
    private readonly int _maxTurns;

    public SnakeLadderGame(Board board, IDice dice, IEnumerable<string> names, int maxTurns = 10_000)
    {
        _board = board;
        _dice = dice;
        _players = new Queue<Player>();
        foreach (var name in names) _players.Enqueue(new Player(name));
        if (_players.Count == 0) throw new ArgumentException("At least one player required.");
        _maxTurns = maxTurns;
    }

    public Player Play()
    {
        for (int turn = 0; turn < _maxTurns; turn++)
        {
            var player = _players.Dequeue();
            player.Position = _board.Move(player.Position, _dice.Roll());
            if (player.Position == _board.Size) return player;
            _players.Enqueue(player);
        }
        throw new InvalidOperationException($"Game did not finish within {_maxTurns} turns.");
    }
}
```

---

## Production Anti-Patterns & Pitfalls

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Separate `Snake` and `Ladder` classes** | Duplicate coordinate validation and $O(N)$ linear scan on every move | Unify into a single `jumps: dict[int, int]` (`start > end` is a snake, `start < end` is a ladder) |
| **Unvalidated jump chains** | Infinite loop or stack overflow if snake tail lands on ladder base | Run DFS/visited-set cycle detection inside `Board` constructor |
| **Hardcoding `random.randint`** | Flaky unit tests that occasionally fail or cannot test exact-win edge cases | Inject `Dice` / `IDice` protocol and use `FixedDice` in tests |
| **No `max_turns` guard** | Server worker hangs forever on a bad board or adversarial dice | Add a `max_turns` bound and raise `GameStalledError` |

---

## Exercises & Interview Follow-Ups

1. **Easy — Minimum Dice Throws (BFS):**
   How would you compute the minimum number of dice rolls required to reach tile `size` from tile `1` on a given `Board`?
   <details><summary>Show Solution</summary>
   Model the board as an unweighted directed graph and run **Breadth-First Search (BFS)** from tile `1`. For each tile `u`, explore `v = board.next_pos(u, roll)` for `roll in 1..6`, tracking a `visited` set so each tile is enqueued at most once. Time complexity is $O(\text{size} \times 6) = O(\text{size})$.
   </details>

2. **Medium — Extra Turn on Rolling a 6 (with 3-Sixes Rule):**
   How do you extend `SnakeLadderGame.play()` so rolling a `6` grants an extra turn, but rolling three consecutive `6`s forfeits the turn and resets the player to their position before the streak?
   <details><summary>Show Solution</summary>
   Save `turn_start_pos = player.pos` before the loop. Track `consecutive_sixes`. On `roll == 6`, increment `consecutive_sixes`; if it hits `3`, restore `player.pos = turn_start_pos`, break out of the bonus loop, and re-enqueue the player. Otherwise, apply `next_pos`, check for win, and continue the bonus loop.
   </details>

3. **Hard / Architecture — Preventing Cycles vs. Allowing Chained Jumps:**
   In an interview, when should you reject chained jumps (`10 -> 25 -> 40`) vs. flatten them? How do you prevent cycles in $O(V)$ time?
   <details><summary>Show Solution</summary>
   Validate at `Board` construction using a 3-color DFS (`UNVISITED=0`, `VISITING=1`, `VISITED=2`) over `jumps.keys()`, which detects any cycle in $O(|J|)$ time. If chained jumps are allowed by game rules, you can pre-flatten `jumps[u] = final_target` during construction so `next_pos()` remains strictly $O(1)$ at runtime.
   </details>


## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes.

- **[Snake and Ladder](/practice/code/lld-snake-and-ladder/):** build the board and the turns.
- **[Snake Game](/practice/code/lld-snake-game/):** another small game with rules.
- **[Deck of Cards](/practice/code/lld-deck-of-cards/):** the sibling lesson.
- **[Order State Machine](/practice/code/lld-order-state-machine/):** turns and states.

For more practice, take the full quiz set [Snake and ladder: turns, jumps and the exact finish](/practice/quiz/lld-snake-and-ladder-turns/) (16 questions).

---

**Next:** [39.2 · Deck of Cards](../02-deck-of-cards/README.md)
