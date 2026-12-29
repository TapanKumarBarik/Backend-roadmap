> **Track:** [39 · Beginner Warm-Up Games](../README.md) · **Part 2 of 2**

# 39.2 · Deck of Cards (Blackjack / Poker Foundation)

<!-- hero: lld -->
**Low-Level Design · Lecture 39.2 · 25 minutes** · Prerequisites: [39.1 · Snake & Ladder](../01-snake-and-ladder/README.md).

> [!sixty]
> 1. A `Card` is a **value object**: rank and suit, frozen, equal by value, safe in a set.
> 2. A deck is the product of ranks and suits: 4 x 13 = 52 unique cards.
> 3. **How cards compare** (ace high or ace low) is a strategy passed to `sorted`, not baked into `Card`.
> 4. Shuffle with an injectable random generator so a seed makes it repeatable.
> 5. Dealing removes cards from the deck, so no card can appear twice.

> [!TIP]
> **Study pack** · [Case 39.02 · Deal the last hand safely · PDF](/notes/lld-study-pack/lld-machine-coding-extensions.pdf)

## Roadmap

A deck of cards looks trivial until the follow-ups arrive: "is your shuffle fair?", "how do you make Blackjack and Poker share the deck?", "is an ace high or low?". This lecture makes the card an **immutable value**, shuffles with Fisher-Yates and an injected random source, and moves the scoring rules into a swappable evaluator.

After this lecture you will be able to:

- model a card as an immutable value object that works as a set member
- shuffle with Fisher-Yates and say why every order is equally likely
- inject the random source so a shuffle can be tested
- swap hand-scoring rules with a Strategy (ace high or low, blackjack or high card)
- pick the winner without the winner code knowing the game

> [!key] **An immutable `Card`, a Fisher-Yates shuffle with an injected random source, and scoring as a strategy.** The data never changes; only the question "what is this hand worth?" does.

<!-- play: lld-pattern-selector-lab -->

> [!tip] **Try it:** In [LLD Studio](/tools/lld-studio/), draw `Card`, `Deck` and `HandEvaluator` with two evaluators, and mark which class knows about aces.

## A puzzle: the same ace, high and low

A 52-card deck is built. A three-card hand is sorted with an ace-high key and an ace-low key. Two shuffles use the same seed. Five cards are dealt. What happens?

```python
import random
from dataclasses import dataclass

RANKS = "23456789TJQKA"
SUITS = "SHDC"


@dataclass(frozen=True)
class Card:
    rank: str
    suit: str


def ace_high(c):
    return RANKS.index(c.rank)


def ace_low(c):
    return (RANKS.index(c.rank) + 1) % 13


deck = [Card(r, s) for s in SUITS for r in RANKS]
print(len(deck), len(set(deck)))
hand = [Card("A", "S"), Card("2", "H"), Card("K", "D")]
print([c.rank for c in sorted(hand, key=ace_high)])
print([c.rank for c in sorted(hand, key=ace_low)])       # same cards, a different strategy

rng = random.Random(7)
a, b = deck[:], deck[:]
rng.shuffle(a)
random.Random(7).shuffle(b)
print(a == b, a == deck, sorted(a, key=lambda c: (c.suit, ace_high(c))) == sorted(deck, key=lambda c: (c.suit, ace_high(c))))

dealt = a[:5]
rest = a[5:]
print(len(dealt), len(rest), len(set(dealt) & set(rest)))
```

<details>
<summary>Answer</summary>

```text
52 52
['2', 'K', 'A']
['A', '2', 'K']
True False True
5 47 0
```

The deck has `52` cards and `52` distinct ones. The same hand sorts as `['2', 'K', 'A']` with the ace-high key and `['A', '2', 'K']` with the ace-low key: the data is the same and only the **strategy** changed. Two shuffles with the same seed give the same order (`True`), but that order differs from the sorted deck (`False`), and it still holds the same cards (`True`). Dealing five leaves `47` and the two groups share no card (`0`).

</details>

---

---

## Why Naive Implementations Break in Production

### The "Biased Shuffle & Mutated Card" Bug

An online Blackjack & Poker platform suffered two subtle production failures during a high-stakes weekend tournament:

1. **The Biased Shuffle:** A junior engineer wrote `cards.sort(key=lambda _: random.random())` (or swapped every element `i` with `random.randint(0, n-1)` instead of `[i, n-1]`). Because naive swaps produce $N^N$ outcomes instead of $N!$, certain permutations became **statistically overrepresented**—sharp players noticed predictable card clusters and exploited the shoe!
2. **Game-Logic Pollution in `Card`:** `Card` had a `get_value()` method hardcoded for Blackjack (`Ace = 11`, `King = 10`). When the team added Texas Hold'em Poker (`Ace = 14`, `King = 13`), they had to fork `Card` into `BlackjackCard` and `PokerCard`, duplicating `Deck`, `Shoe`, and serialization logic.
3. **The Verified Fix:**
   - Use **Fisher-Yates** (`random.shuffle` in Python / `Random.Shared.Shuffle` or manual `i` to `n-1` swap in C#) for mathematically uniform $1/N!$ permutations.
   - Make `Card` a frozen value object (`@dataclass(frozen=True)` / `sealed record`) with no game rules.
   - Inject `IHandEvaluator` / `HandEvaluator` Strategy per game mode.

| Dimension | Naive Approach | Production-Grade LLD |
| :--- | :--- | :--- |
| **Shuffling** | `sort(key=random)` or `swap(i, rand(0, n-1))` (biased!) | Fisher-Yates shuffle ($O(N)$ time, $O(1)$ space, uniform $1/N!$) |
| **Card Representation** | Mutable class with `game_value` property | Immutable value object (`frozen=True` / `sealed record`) |
| **Multi-Game Support** | Subclasses (`PokerCard`, `BlackjackCard`) | Pure `Card` + Strategy (`PokerEvaluator`, `BlackjackEvaluator`) |
| **Multi-Deck Shoe** | Single hardcoded 52-card list | `Deck(num_decks=6)` parameterized shoe with `remaining()` & `reshuffle()` |

---

## Architecture & Strategy Pattern

**Core Deck & Card Model:**

```mermaid
classDiagram
    direction LR
    class Suit {
        <<enumeration>>
        CLUBS
        DIAMONDS
        HEARTS
        SPADES
    }
    class Card {
        <<value object>>
        +Suit suit
        +Rank rank
    }
    class Deck {
        -list~Card~ _cards
        +shuffle()
        +draw() Card
        +remaining() int
    }
    Deck o-- Card
    Card --> Suit

    style Card fill:#1e3a5f,stroke:#60a5fa,color:#f8fafc
    style Deck fill:#065f46,stroke:#34d399,color:#f8fafc
```

**Hand Evaluation Strategy:**

```mermaid
classDiagram
    direction TB
    class HandEvaluator {
        <<interface>>
        +score(cards) int
    }
    class BlackjackEvaluator {
        +score(cards) int
    }
    class PokerHighCardEvaluator {
        +score(cards) int
    }
    HandEvaluator <|.. BlackjackEvaluator
    HandEvaluator <|.. PokerHighCardEvaluator

    style HandEvaluator fill:#312e81,stroke:#a78bfa,color:#f8fafc
```

**Step 1: Shuffle & Draw**

```mermaid
flowchart TD
    NEW["Deck(num_decks=1)"] -->|"52 * N Cards"| SHUF["Fisher-Yates Shuffle O(N)"]
    SHUF --> DRAW(["draw()"])
    DRAW -->|"cards non-empty"| POP["Pop top Card O(1)"]
    DRAW -->|"cards empty"| ERR["Raise EmptyDeckError"]

    style SHUF fill:#312e81,stroke:#a78bfa,color:#f8fafc
    style POP fill:#065f46,stroke:#34d399,color:#f8fafc
    style ERR fill:#7f1d1d,stroke:#f87171,color:#f8fafc
```

**Step 2: Hand Evaluation**

```mermaid
flowchart TD
    HAND["Player Hand"] -->|"Blackjack"| BJ["BlackjackEvaluator (Ace = 1 or 11)"]
    HAND -->|"Poker"| PK["PokerEvaluator (Ace = 14)"]

    style BJ fill:#1e3a5f,stroke:#60a5fa,color:#f8fafc
    style PK fill:#1e3a5f,stroke:#60a5fa,color:#f8fafc
```

---

## Full Production Implementation (Python & C#)

### Python (`3.12+`)

```python
from __future__ import annotations

from dataclasses import dataclass
from enum import Enum, IntEnum
import random
from typing import Protocol, Sequence


class Suit(str, Enum):
    CLUBS = "CLUBS"
    DIAMONDS = "DIAMONDS"
    HEARTS = "HEARTS"
    SPADES = "SPADES"


class Rank(IntEnum):
    TWO = 2
    THREE = 3
    FOUR = 4
    FIVE = 5
    SIX = 6
    SEVEN = 7
    EIGHT = 8
    NINE = 9
    TEN = 10
    JACK = 11
    QUEEN = 12
    KING = 13
    ACE = 14


@dataclass(frozen=True)
class Card:
    suit: Suit
    rank: Rank

    def __str__(self) -> str:
        return f"{self.rank.name}_OF_{self.suit.value}"


class EmptyDeckError(RuntimeError):
    pass


class Deck:
    def __init__(self, num_decks: int = 1, rng: random.Random | None = None) -> None:
        if num_decks < 1:
            raise ValueError("num_decks must be >= 1")
        self._num_decks = num_decks
        self._rng = rng or random.Random()
        self._cards: list[Card] = []
        self.reset()

    def reset(self) -> None:
        self._cards = [
            Card(suit, rank)
            for _ in range(self._num_decks)
            for suit in Suit
            for rank in Rank
        ]

    def shuffle(self) -> None:
        # Fisher-Yates O(N) uniform shuffle
        for i in range(len(self._cards) - 1, 0, -1):
            j = self._rng.randint(0, i)
            self._cards[i], self._cards[j] = self._cards[j], self._cards[i]

    def draw(self) -> Card:
        if not self._cards:
            raise EmptyDeckError("Cannot draw from an empty deck")
        return self._cards.pop()

    def draw_many(self, count: int) -> list[Card]:
        if count < 0:
            raise ValueError("count must be >= 0")
        if count > len(self._cards):
            raise EmptyDeckError(f"Requested {count} cards, only {len(self._cards)} left")
        return [self.draw() for _ in range(count)]

    def remaining(self) -> int:
        return len(self._cards)


class HandEvaluator(Protocol):
    def score(self, cards: Sequence[Card]) -> int: ...


class BlackjackEvaluator:
    def score(self, cards: Sequence[Card]) -> int:
        total = 0
        aces = 0
        for card in cards:
            if card.rank == Rank.ACE:
                aces += 1
                total += 11
            elif card.rank >= Rank.TEN:
                total += 10
            else:
                total += int(card.rank)

        while total > 21 and aces > 0:
            total -= 10
            aces -= 1
        return total


if __name__ == "__main__":
    deck = Deck(num_decks=1, rng=random.Random(42))
    deck.shuffle()
    hand = deck.draw_many(2)
    evaluator = BlackjackEvaluator()
    print("Hand:", [str(c) for c in hand], "Blackjack Score:", evaluator.score(hand))
```

### C# (`12 / .NET 8+`)

```csharp
using System;
using System.Collections.Generic;

public enum Suit { Clubs, Diamonds, Hearts, Spades }

public enum Rank
{
    Two = 2, Three, Four, Five, Six, Seven, Eight, Nine, Ten,
    Jack = 11, Queen = 12, King = 13, Ace = 14
}

public sealed record Card(Suit Suit, Rank Rank);

public sealed class Deck
{
    private readonly List<Card> _cards = new();
    private readonly int _numDecks;
    private readonly Random _rng;

    public Deck(int numDecks = 1, Random? rng = null)
    {
        if (numDecks < 1) throw new ArgumentOutOfRangeException(nameof(numDecks));
        _numDecks = numDecks;
        _rng = rng ?? Random.Shared;
        Reset();
    }

    public int Remaining => _cards.Count;

    public void Reset()
    {
        _cards.Clear();
        for (int d = 0; d < _numDecks; d++)
            foreach (Suit s in Enum.GetValues<Suit>())
                foreach (Rank r in Enum.GetValues<Rank>())
                    _cards.Add(new Card(s, r));
    }

    public void Shuffle()
    {
        for (int i = _cards.Count - 1; i > 0; i--)
        {
            int j = _rng.Next(0, i + 1);
            (_cards[i], _cards[j]) = (_cards[j], _cards[i]);
        }
    }

    public Card Draw()
    {
        if (_cards.Count == 0)
            throw new InvalidOperationException("Cannot draw from an empty deck.");
        Card top = _cards[^1];
        _cards.RemoveAt(_cards.Count - 1);
        return top;
    }
}

public interface IHandEvaluator
{
    int Score(IReadOnlyList<Card> cards);
}

public sealed class BlackjackEvaluator : IHandEvaluator
{
    public int Score(IReadOnlyList<Card> cards)
    {
        int total = 0, aces = 0;
        foreach (var card in cards)
        {
            if (card.Rank == Rank.Ace) { aces++; total += 11; }
            else if (card.Rank >= Rank.Ten) total += 10;
            else total += (int)card.Rank;
        }
        while (total > 21 && aces > 0) { total -= 10; aces--; }
        return total;
    }
}
```

---

## Production Anti-Patterns & Pitfalls

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Naive swap `[0, n-1]` for every `i`** | $N^N$ distribution doesn't divide $N!$, causing biased card deals | Use **Fisher-Yates** (`j = rng.randint(0, i)` for `i` down to `1`) |
| **Drawing from index `0` (`pop(0)`)** | $O(N)$ array shift on every draw | Draw from the **tail** (`pop()` / `_cards[^1]`) in $O(1)$ |
| **Hardcoding Blackjack values on `Card`** | Cannot reuse `Deck` or `Card` for Poker, Uno, or Rummy | Keep `Card` pure; inject a game-specific `HandEvaluator` Strategy |
| **Returning mutable internal `_cards` list** | Callers can peek at upcoming cards or mutate deck state | Keep `_cards` private and expose only `remaining()`, `draw()`, `shuffle()` |

---

## Exercises & Interview Follow-Ups

1. **Easy — Blackjack Soft vs. Hard 17:**
   Why does `BlackjackEvaluator.score()` subtract `10` per Ace in a `while total > 21 and aces > 0` loop? What happens with two Aces + Nine?
   <details><summary>Show Solution</summary>
   Initially both Aces count as `11` (`11 + 11 + 9 = 31`). The loop converts one Ace to `1` (`31 - 10 = 21`), leaving `aces = 1`. The player gets `21` instead of busting.
   </details>

2. **Medium — Thread-Safe Multi-Table Shoe:**
   If multiple dealer threads draw from a shared `Deck` or `Shoe`, how do you prevent two players from drawing the exact same `Card`?
   <details><summary>Show Solution</summary>
   Protect `draw()`, `shuffle()`, and `reset()` with a `threading.Lock` (Python) or `lock (_sync)` (C#), or confine each table's `Deck` to a single-threaded actor/event-loop partition.
   </details>

3. **Hard / Architecture — Provably Fair / Auditable Shuffling:**
   In regulated online gaming, how do you prove to an auditor that a `Deck` was shuffled before cards were dealt and not rigged mid-game?
   <details><summary>Show Solution</summary>
   Use a cryptographic PRNG (`secrets` / `RandomNumberGenerator.GetInt32`) to generate the shuffle order, serialize the full 52-card sequence + a random salt, publish its **SHA-256 commitment hash** to players *before* dealing, and reveal the sequence + salt after the hand finishes.
   </details>

## Problems to solve in the code editor

Write the code yourself, press **Run tests**, and fix it until every test passes. These three are written for this lecture; every one has tests that catch the usual wrong answers.

- **[Deck of Cards: A Card That Cannot Change](/practice/code/deck39-card-value/):** an immutable Card with checked fields, equality, hash, text form and parser.
- **[Deck of Cards: Fisher-Yates Shuffle With an Injected Random Source](/practice/code/deck39-fisher-yates/):** a shuffle into a new list that a test can script.
- **[Deck of Cards: Swappable Hand Evaluators](/practice/code/deck39-hand-evaluator/):** two evaluators and a winner function that does not know the game.

More practice on the same ideas:

- **[Deck of Cards](/practice/code/lld-deck-of-cards/):** build the deck, shuffle and deal.
- **[Snake and Ladder](/practice/code/lld-snake-and-ladder/):** the sibling lesson.
- **[Mask a Card Number](/practice/code/mask-card-number/):** a different kind of card.
- **[Discount Strategies via Polymorphism](/practice/code/oop-discount-polymorphism/):** swap a rule by strategy.

For more practice, take the full quiz set [Deck of cards: value objects, strategies and a seeded shuffle](/practice/quiz/lld-deck-of-cards-strategy/) (16 questions).

## What you'd say in two minutes

> "A card is a value: rank and suit, immutable, equal by value and hashable. The deck shuffles with Fisher-Yates, walking from the end and swapping each position with a random position at or before it, which makes every order equally likely, and the random source is passed in so a test can script it. Scoring is a Strategy: a Blackjack evaluator counts an ace as 11 or 1 and a High-Card evaluator does not, and the code that picks the winner only calls score, so a new game is a new small class."

## One-page cheat sheet

```text
Card(rank, suit)   frozen, __eq__ + __hash__ from the same fields
Fisher-Yates:  for i = n-1 down to 1:  j = random in 0..i;  swap(a[i], a[j])
  every one of the n! orders is reachable by exactly one sequence of choices
  Wrong: swap with a random position ANYWHERE (n**n paths, biased)
Inject the random source:  shuffle(items, rand_below)
Strategy:  evaluator.score(hand);  winner() never mentions ranks
Blackjack ace: count all aces as 1, add 10 once if it still fits in 21
```

---

## Check yourself

> [!cheatsheet] Deck of Cards — Master Cheat Sheet
> ### 1. Value Objects, Shuffling & Scoring Strategy
> - **Immutable `Card`:** Use `@dataclass(frozen=True)` (Python) or `sealed record` (C#) with `rank` and `suit`; equal by value and safe in `set`/`dict`.
> - **Fisher-Yates Shuffle:** Loop `i` from `n - 1` down to `1`, pick `j = rng.randint(0, i)`, and swap `a[i], a[j]` so all $N!$ permutations are equally likely.
> - **Injected RNG:** Pass `random.Random` / `rand_below` into `shuffle()` so seeded tests are reproducible.
> - **Swappable `HandEvaluator`:** Keep `Card` game-agnostic; inject a `HandEvaluator` Strategy (`BlackjackEvaluator`, `HighCardEvaluator`) so `winner()` never hardcodes rank rules.
>
> ### 2. Design & Interview Checklist
> - [ ] Draw from the tail (`pop()`) in $O(1)$ instead of `pop(0)` ($O(n)$)
> - [ ] Never expose the mutable internal `_cards` list directly
> - [ ] Count Blackjack Aces as `11` initially and subtract `10` while `total > 21 and aces > 0`
> - [ ] Guard multi-table shoes with a lock or single-threaded actor if dealers share a deck

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Deck of Cards Quiz](/practice/quiz/lld-sys-39-02-deck-of-cards/).

<details>
<summary><strong>1. Why should <code>Card</code> be an immutable value object (<code>@dataclass(frozen=True)</code> / <code>sealed record</code>)?</strong></summary>

Two <code>Card("A", "S")</code> instances represent the same card, so they must compare equal by value and have a stable hash for <code>set</code>/<code>dict</code> membership without ever mutating rank or suit.
</details>

<details>
<summary><strong>2. Why is swapping each index <code>i</code> with a random index in <code>0..n-1</code> biased, unlike Fisher-Yates (<code>0..i</code>)?</strong></summary>

Choosing from <code>0..n-1</code> $n$ times creates $N^N$ equally likely outcomes, which does not divide $N!$ evenly (for $N \ge 3$), so some permutations occur more often than others. Fisher-Yates produces exactly $N!$ paths.
</details>

<details>
<summary><strong>3. Why should <code>Card</code> not store a hardcoded integer <code>value</code> (like Ace = 11)?</strong></summary>

Ace is 11 or 1 in Blackjack, 14 in Ace-high Poker, and 1 in Ace-low games. Moving scoring into a <code>HandEvaluator</code> Strategy lets one <code>Card</code> and <code>Deck</code> serve any card game.
</details>

<details>
<summary><strong>4. Why does <code>Deck.draw()</code> pop from the end of the list instead of index <code>0</code>?</strong></summary>

<code>pop()</code> from the tail is $O(1)$, whereas <code>pop(0)</code> shifts all remaining elements in $O(N)$ time.
</details>

<details>
<summary><strong>5. How does <code>BlackjackEvaluator</code> score a hand with two Aces and a Nine?</strong></summary>

It starts with both Aces as 11 (<code>11 + 11 + 9 = 31</code>), then converts one Ace to 1 by subtracting 10 while <code>total &gt; 21</code>, yielding <code>21</code> instead of busting.
</details>

<details>
<summary><strong>6. How do you make <code>Deck.shuffle()</code> deterministic in unit tests?</strong></summary>

Inject the random source (e.g., <code>random.Random(seed)</code> or a scripted <code>rand_below</code> function) into the deck/shuffler rather than calling global <code>random</code> state.
</details>

---

## Summary

- **Value object cards:** Model `Card(rank, suit)` as an immutable, hashable value object with no game-specific scoring baked in.
- **Unbiased, testable shuffle:** Use Fisher-Yates (`0..i`) with an injected RNG so every permutation is uniform and tests are repeatable.
- **$O(1)$ dealing:** Keep `_cards` private and deal from the tail (`pop()`) so cards are never duplicated or shifted in $O(N)$.
- **Strategy-based scoring:** Swap `HandEvaluator` implementations (Blackjack, High-Card, Poker) without touching `Card` or `Deck`.

> [!check]
> - I can model a card as an immutable value object that works as a set member
> - I can shuffle with Fisher-Yates and say why every order is equally likely
> - I can inject the random source so a shuffle can be tested
> - I can swap hand-scoring rules with a Strategy (ace high or low, blackjack or high card)
> - I can pick the winner without the winner code knowing the game

## Go deeper on the site

- [39.1 · Snake & Ladder](../01-snake-and-ladder/README.md): the previous lecture
- [Track 39 overview](../README.md)

## Further reading

- [Wikipedia: the Fisher-Yates shuffle](https://en.wikipedia.org/wiki/Fisher%E2%80%93Yates_shuffle)
- [Python docs: `random.shuffle` and `random.Random`](https://docs.python.org/3/library/random.html)
- [Python docs: `enum`, `IntEnum` for ranks](https://docs.python.org/3/library/enum.html)

## Next

**[Back to the track overview](../README.md)**: pick the next track.
