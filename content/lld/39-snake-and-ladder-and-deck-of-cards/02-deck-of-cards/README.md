> **Track:** [39 · Beginner Warm-Up Games](../README.md) · **Part 2 of 2**

# 39.2 · Deck of Cards

> **Prerequisites:** [39.1 · Snake & Ladder](../01-snake-and-ladder/README.md)  
> **Reading time:** ~20 minutes

```mermaid
classDiagram
    class Suit { <<enumeration>> CLUBS DIAMONDS HEARTS SPADES }
    class Card { +Suit suit +int rank }
    class Deck { +list~Card~ cards +shuffle() +draw() Card }
    Deck o-- Card
    Card --> Suit
```

## Python Implementation

```python
from dataclasses import dataclass
from enum import Enum
import random


class Suit(str, Enum):
    CLUBS = "CLUBS"
    DIAMONDS = "DIAMONDS"
    HEARTS = "HEARTS"
    SPADES = "SPADES"


@dataclass(frozen=True)
class Card:
    suit: Suit
    rank: int  # 2..14 (14 = Ace)


class Deck:
    def __init__(self) -> None:
        self._cards = [Card(s, r) for s in Suit for r in range(2, 15)]

    def shuffle(self) -> None:
        random.shuffle(self._cards)

    def draw(self) -> Card:
        if not self._cards:
            raise IndexError("Deck is empty")
        return self._cards.pop()
```

## C# Implementation

```csharp
using System;
using System.Collections.Generic;

public enum Suit { Clubs, Diamonds, Hearts, Spades }
public sealed record Card(Suit Suit, int Rank);

public sealed class Deck
{
    private readonly List<Card> _cards = new();
    public Deck()
    {
        foreach (Suit s in Enum.GetValues<Suit>())
            for (int r = 2; r <= 14; r++) _cards.Add(new Card(s, r));
    }
    public Card Draw() { var c = _cards[^1]; _cards.RemoveAt(_cards.Count - 1); return c; }
}
```

## Interview Follow-Ups
1. **How do you make Blackjack's Ace (`1` or `11`) and Poker's Ace-high work cleanly without duplicating `Card`?**
   <details><summary>Show Answer</summary>Keep `Card` pure (immutable `Suit` + `Rank`) and inject a game-specific `HandEvaluator` Strategy that computes point values.</details>

---

**Back to track:** [39 · Beginner Warm-Up Games](../README.md)
