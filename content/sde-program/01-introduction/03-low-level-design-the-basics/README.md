# Low-Level Design: The Basics

<!-- hero: lld -->
**Track 01: Introduction · Lecture 3 of 182 · Days 3 and 4** · Prerequisites: [lecture 2](../02-high-level-design-the-basics/README.md); classes in Python or JavaScript (new to them? read [Classes, objects and OOP building blocks](../../../lld/01-classes-objects-and-oop-building-blocks/README.md) first)

> [!sixty]
> 1. **LLD is the inside of one box.** Which classes exist, what each one is responsible for, and how they depend on each other.
> 2. **Nouns are candidate classes, verbs are candidate methods.** Then look for the hidden class (a cart holds a product and how many: a `CartLine`) and for what will change.
> 3. **Put an interface where change is coming.** The requirements said new kinds of discount keep arriving, so a discount is an interface, and a new offer is a new class instead of another `elif` in the cart.
> 4. **Test the design with the change request.** A good design takes one more requirement as a new class and a line or two of wiring. A bad one is edited all over.
> 5. **Count money in whole units.** Keep prices in paise, not floats: `0.1 + 0.2` is not `0.3`, and money rounding is one of the edge cases an interviewer tests.

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/01-introduction/03-low-level-design-the-basics.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

## Roadmap

Low-level design (LLD) is the inside of one box from lecture 2's diagram: the classes, what each one is responsible for, and how they talk to each other. It is also an interview round of its own, called object-oriented design or machine coding. The full treatment is [track 09](../../09-lld-object-oriented-design/README.md) and [track 10](../../10-lld-practical-design/README.md) (lectures 108 to 128). This lecture is the first look, built around one small example you will extend yourself: a shopping cart with discounts.

After this lecture you will be able to:

- say what a class, an interface and a responsibility are, and why they matter
- turn a short list of requirements into a class diagram, and the diagram into code
- add a new rule to a design without editing the classes that already work
- say what an LLD interviewer looks for, and avoid the common ways to lose the round

> [!key] Low-level design is deciding which classes exist, what each one is responsible for, and how they depend on each other, so that the code is correct today and a new requirement means adding code, not rewriting it. The test of an LLD is the change request: how much breaks when the business asks for one more thing.

## What LLD is

Four words carry most of it:

| Word | Meaning | In the cart |
|---|---|---|
| **Class** | A kind of thing your program knows about: its data and what it can do | `Cart`, `Product`, `CartLine` |
| **Object** | One particular thing of that kind | *this* shopper's cart |
| **Responsibility** | The one job a class does, and the data it owns to do it | The cart keeps its lines and adds up the total; a product knows its price |
| **Interface** | A promise of what something can do, without saying how. Other code depends on the promise, not on the class behind it | "A discount can say how much it takes off a cart" |

Python has no `interface` keyword. The usual way to write one is an abstract base class from the standard library's [`abc`](https://docs.python.org/3/library/abc.html) module: a class with methods marked `@abstractmethod`, which cannot be made into an object until a subclass fills those methods in.

JavaScript has no `interface` keyword either. The JavaScript version of the code below uses a base class whose constructor refuses to build the base itself ([`new.target`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/new.target) tells it which class was asked for) and whose method throws until a subclass replaces it. TypeScript adds a real `interface` that is checked before the code runs.

> [!model] A wall socket is an interface. The kettle does not know whether the power comes from coal, wind or a battery, and the power station does not know whether you plugged in a kettle or a laptop. Both sides depend on the shape of the socket, so either side can be swapped without touching the other.

## From requirements to a class diagram

A design starts from requirements, the same as in lecture 2. Here are the cart's, as a product manager might write them:

1. A shopper adds products to a cart, in any quantity, and can remove them.
2. Each product has a code (SKU), a name and a price.
3. The cart shows the subtotal, and the total after discounts.
4. Offers this month: **buy 2 coffee packs, get 1 free**, and **10% off orders of Rs 1,000 or more**.
5. Marketing adds new kinds of offers every few weeks.

A reliable first pass:

- **The nouns are candidate classes**: shopper, product, cart, discount, offer. Some are the same thing (offer and discount), and some do not need a class yet (the shopper does nothing in these requirements).
- **The verbs are candidate methods**: add, remove, show the subtotal, show the total, take off a discount.
- **Look for the hidden class.** "Adds products in any quantity" means the cart holds *a product and how many*: that pair is a class of its own, a `CartLine`.
- **Look for what will change.** Requirement 5 is the most important line on the list: new kinds of discount will keep coming. That is where the interface goes.

```mermaid
flowchart LR
  R["Requirements"] --> N["Nouns and verbs"]
  N --> C["Classes and their jobs"]
  C --> REL["Relationships"]
  REL --> CODE["Code"]
  CODE --> CR["A change request"]
  CR -- "what had to change?" --> C
```

Here is the design as a UML class diagram, in two parts: the cart and what it holds, then the discounts. You do not need all of UML: boxes with the important fields and methods, and a few kinds of line, are enough for an interview ([UML as a sketch](https://martinfowler.com/bliki/UmlAsSketch.html), as Martin Fowler calls it).

```mermaid
classDiagram
  class Cart {
    -lines
    -discounts
    +add(product, quantity)
    +remove(sku)
    +apply(discount)
    +subtotal() int
    +total() int
  }
  class CartLine {
    +product
    +quantity
    +subtotal() int
  }
  class Product {
    +sku
    +name
    +price
  }
  Cart *-- "0..*" CartLine : holds
  CartLine --> Product : refers to
```

```mermaid
classDiagram
  class Cart {
    +apply(discount)
    +total() int
  }
  class Discount {
    <<abstract>>
    +amount(cart) int
  }
  class PercentOff {
    +percent
    +minimum
    +amount(cart) int
  }
  class BuyXGetYFree {
    +sku
    +buy
    +free
    +amount(cart) int
  }
  Cart o-- "0..*" Discount : applies
  Discount <|-- PercentOff
  Discount <|-- BuyXGetYFree
```

How to read the lines:

| Line | Name | Meaning here |
|---|---|---|
| Filled diamond | **Composition** | The cart owns its lines: a line does not exist without its cart |
| Plain arrow | **Association** | A line refers to a product, which exists on its own (in the catalogue) |
| Hollow diamond | **Aggregation** | The cart uses discounts, which exist on their own and can be shared by many carts |
| Hollow triangle | **Inheritance** (here, implementing an interface) | `PercentOff` *is a* `Discount`: it can stand wherever a discount is expected |

## The design in code

````carousel

```python
# A shopping cart whose discounts are pluggable: the cart only knows the Discount interface.
from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass(frozen=True)
class Product:
    sku: str
    name: str
    price: int  # in paise (1 rupee = 100 paise): whole numbers, so totals never drift


@dataclass
class CartLine:
    product: Product
    quantity: int

    def subtotal(self):
        return self.product.price * self.quantity


class Discount(ABC):
    """Anything that can take money off a cart. The cart only knows this interface."""

    @abstractmethod
    def amount(self, cart):
        """How much to take off, in paise."""


class PercentOff(Discount):
    def __init__(self, percent, minimum=0):
        self.percent = percent
        self.minimum = minimum

    def amount(self, cart):
        subtotal = cart.subtotal()
        return subtotal * self.percent // 100 if subtotal >= self.minimum else 0


class BuyXGetYFree(Discount):
    def __init__(self, sku, buy, free):
        self.sku, self.buy, self.free = sku, buy, free

    def amount(self, cart):
        line = cart.line(self.sku)
        if line is None:
            return 0
        groups = line.quantity // (self.buy + self.free)
        return groups * self.free * line.product.price


class Cart:
    def __init__(self):
        self._lines = {}
        self._discounts = []

    def add(self, product, quantity=1):
        if quantity <= 0:
            raise ValueError("quantity must be positive")
        line = self._lines.get(product.sku)
        if line:
            line.quantity += quantity
        else:
            self._lines[product.sku] = CartLine(product, quantity)

    def remove(self, sku):
        self._lines.pop(sku, None)

    def line(self, sku):
        return self._lines.get(sku)

    def apply(self, discount):
        self._discounts.append(discount)

    def subtotal(self):
        return sum(line.subtotal() for line in self._lines.values())

    def total(self):
        off = sum(d.amount(self) for d in self._discounts)
        return max(0, self.subtotal() - off)


def rupees(paise):
    return f"Rs {paise // 100}.{paise % 100:02d}"


coffee = Product("CF-01", "Coffee beans 250 g", 45000)
mug = Product("MG-02", "Mug", 29950)

cart = Cart()
cart.add(coffee, 3)
cart.add(mug)
print("subtotal:", rupees(cart.subtotal()))

cart.apply(BuyXGetYFree("CF-01", buy=2, free=1))
cart.apply(PercentOff(10, minimum=100000))
print("total:   ", rupees(cart.total()))
```

```text
subtotal: Rs 1649.50
total:    Rs 1034.55
```

<!-- slide -->

```javascript
// A shopping cart whose discounts are pluggable: the cart only knows the Discount interface.
class Product {
  constructor(sku, name, price) {
    this.sku = sku;
    this.name = name;
    this.price = price; // in paise (1 rupee = 100 paise): whole numbers, so totals never drift
    Object.freeze(this);
  }
}

class CartLine {
  constructor(product, quantity) {
    this.product = product;
    this.quantity = quantity;
  }

  subtotal() {
    return this.product.price * this.quantity;
  }
}

/** Anything that can take money off a cart. The cart only knows this interface. */
class Discount {
  constructor() {
    if (new.target === Discount) throw new TypeError('Discount is an interface: make a subclass');
  }

  /** How much to take off, in paise. */
  amount(cart) {
    throw new Error(`${this.constructor.name} must say how much it takes off ${cart}`);
  }
}

class PercentOff extends Discount {
  constructor(percent, minimum = 0) {
    super();
    this.percent = percent;
    this.minimum = minimum;
  }

  amount(cart) {
    const subtotal = cart.subtotal();
    return subtotal >= this.minimum ? Math.floor((subtotal * this.percent) / 100) : 0;
  }
}

class BuyXGetYFree extends Discount {
  constructor(sku, buy, free) {
    super();
    this.sku = sku;
    this.buy = buy;
    this.free = free;
  }

  amount(cart) {
    const line = cart.line(this.sku);
    if (!line) return 0;
    const groups = Math.floor(line.quantity / (this.buy + this.free));
    return groups * this.free * line.product.price;
  }
}

class Cart {
  #lines = new Map(); // private: only the cart's own methods can touch it
  #discounts = [];

  add(product, quantity = 1) {
    if (quantity <= 0) throw new RangeError('quantity must be positive');
    const line = this.#lines.get(product.sku);
    if (line) line.quantity += quantity;
    else this.#lines.set(product.sku, new CartLine(product, quantity));
  }

  remove(sku) {
    this.#lines.delete(sku);
  }

  line(sku) {
    return this.#lines.get(sku);
  }

  apply(discount) {
    this.#discounts.push(discount);
  }

  subtotal() {
    let sum = 0;
    for (const line of this.#lines.values()) sum += line.subtotal();
    return sum;
  }

  total() {
    const off = this.#discounts.reduce((sum, d) => sum + d.amount(this), 0);
    return Math.max(0, this.subtotal() - off);
  }
}

const rupees = (paise) => `Rs ${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, '0')}`;

const coffee = new Product('CF-01', 'Coffee beans 250 g', 45000);
const mug = new Product('MG-02', 'Mug', 29950);

const cart = new Cart();
cart.add(coffee, 3);
cart.add(mug);
console.log('subtotal:', rupees(cart.subtotal()));

cart.apply(new BuyXGetYFree('CF-01', 2, 1));
cart.apply(new PercentOff(10, 100000));
console.log('total:   ', rupees(cart.total()));
```

```text
subtotal: Rs 1649.50
total:    Rs 1034.55
```

````

Three coffee packs at Rs 450 and a mug at Rs 299.50 make Rs 1,649.50. Buy 2, get 1 free takes off one pack (Rs 450), and 10% of the subtotal takes off Rs 164.95. Things worth noticing:

- **Each class has one job.** A `Product` knows its price; a `CartLine` knows its own subtotal; the `Cart` adds lines up; each discount knows its own rule.
- **The cart never asks what kind of discount it holds.** It calls `amount` on each one, and each answers in its own way. That is **polymorphism**, and it is why a new kind of offer will not touch `Cart`.
- **The fields are private.** In Python that is a convention (the leading underscore); in JavaScript a [`#` field](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Classes/Private_properties) is truly private, and code outside the class cannot even read it. Other code adds and removes through methods, so the cart can check its rules (`quantity` must be positive) in one place. That is **encapsulation**.
- **A design question is hiding in `total()`**: both discounts are worked out on the full subtotal. Should the 10% apply before or after the free coffee? That is a business rule, not a coding one. In an interview, notice it and ask.

### Why money is in paise

````carousel

```python
print(0.1 + 0.2)
print(0.1 + 0.2 == 0.3)
print(10 + 20 == 30)  # the same sum in paise
```

```text
0.30000000000000004
False
True
```

<!-- slide -->

```javascript
console.log(0.1 + 0.2);
console.log(0.1 + 0.2 === 0.3);
console.log(10 + 20 === 30); // the same sum in paise
```

```text
0.30000000000000004
false
true
```

````

Floating-point numbers cannot hold most decimal fractions exactly ([the Python tutorial explains why](https://docs.python.org/3/tutorial/floatingpoint.html)). Keep money as whole numbers of the smallest unit (paise, cents), or use the [`decimal`](https://docs.python.org/3/library/decimal.html) module. JavaScript's [`Number`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number) is the same kind of 64-bit float, so the same rule holds there. Interviewers notice this one.

### The version that does not scale

This is the design most people write first:

````carousel

```python
# The first version many people write: the cart knows every kind of discount.
def cart_total(subtotal, discounts):
    total = subtotal
    for kind, value in discounts:
        if kind == "percent":
            total -= subtotal * value // 100
        elif kind == "flat":
            total -= value
        # every new kind of offer means another elif, here, inside the cart
    return max(0, total)


print(cart_total(164950, [("percent", 10), ("flat", 20000)]))
```

```text
128455
```

<!-- slide -->

```javascript
// The first version many people write: the cart knows every kind of discount.
function cartTotal(subtotal, discounts) {
  let total = subtotal;
  for (const [kind, value] of discounts) {
    if (kind === 'percent') total -= Math.floor((subtotal * value) / 100);
    else if (kind === 'flat') total -= value;
    // every new kind of offer means another else if, here, inside the cart
  }
  return Math.max(0, total);
}

console.log(cartTotal(164950, [['percent', 10], ['flat', 20000]]));
```

```text
128455
```

````

It works (Rs 1,284.55), and for two rules it is shorter. But requirement 5 says new offers keep coming, and each one means editing this function, the one every checkout runs through, and testing all the old rules again. The interface version turns "edit the cart" into "add a class". That idea has a name, the **open/closed principle**: code should be open to extension (new discounts) but closed to modification (the cart stays as it is).

> [!pitfall] Starting from a pattern. The `Discount` interface above is what books call the *Strategy pattern*, but you get to it by asking "what will change?", not by opening a catalogue of patterns. Patterns put where nothing varies only add classes to read.

> [!pitfall] The god class. A `Cart` that also sends emails, writes to the database and prints invoices has many reasons to change, so every change risks all of them. Robert C. Martin's [single responsibility principle](https://blog.cleancoder.com/uncle-bob/2014/05/08/SingleReponsibilityPrinciple.html) puts it as: "Gather together the things that change for the same reasons. Separate those things that change for different reasons."

> [!pitfall] Inheritance to reuse code. `class Cart(list)` saves a few lines and then exposes `sort`, `reverse` and `clear` on a cart. Prefer holding a list (composition) and inheriting only for a real *is a* relationship.

## How LLD rounds are evaluated

The round comes in two common forms. Which one you get varies by company and level: ask the recruiter, as in [lecture 1](../01-dare-to-dream-how-this-program-works/README.md).

- **Object-oriented design** (about 45 to 60 minutes): a short prompt ("design a parking lot"), a conversation, a class diagram and the key methods in code.
- **Machine coding** (often 60 to 120 minutes): you write a small system that runs, sometimes with tests, and often get a change request near the end.

Either way, the interviewer is watching the same things:

| What they look for | A strong signal | A weak signal |
|---|---|---|
| Requirements | Asks questions, writes the answers down, agrees what is out of scope | Starts typing in the first minute |
| Classes and their jobs | Each class has one clear job, and keeps its data and the behaviour on that data together | One giant class; or classes that are only bags of fields while one "manager" does everything |
| Interfaces where change is likely | Depends on an interface exactly where the requirements say "new kinds will come" | `if kind == ...` chains; or interfaces everywhere, for things that never change |
| Correctness | Edge cases handled: empty cart, zero or negative quantity, a discount bigger than the order, money rounding | Only the happy path works |
| The change request | A new requirement means a new class and a line or two of wiring | A new requirement means edits all over |
| Code | Clear names, small methods, it runs | Pseudo-code that never ran (fatal in machine coding) |
| Talking | Says why at each choice, and what was traded away | Silent, or names patterns without reasons |

A sensible use of a 45-minute round: 5 minutes on requirements, 10 on classes and the diagram, 20 on the core code, 5 on a change request, and 5 on tests and edge cases. The site's [LLD interview playbook](../../../lld/21-lld-interview-playbook/README.md) goes through each step.

## Practice

### 1. Nouns and verbs

*A library lends books to members. A member can borrow up to 3 books at a time, for 14 days. Late returns cost Rs 5 a day.* List the candidate classes and methods. Which class is hidden?

<details>
<summary>Answer</summary>

Classes: `Library`, `Book` (or `BookCopy`: the library may own three copies of one title, and you lend a copy, not a title), `Member`, and the hidden one, `Loan`: "lends" and "14 days" and "late" all describe a loan, which has a copy, a member, a borrowed date and a due date. Methods: `borrow(member, copy)` (refuses a fourth book), `return_copy(copy)`, `Loan.fine(today)`. If the fine rule might change (members on a premium plan pay nothing), the fine becomes an interface, like the discount.

</details>

### 2. Name the relationship

Composition, association, aggregation or inheritance? (a) An order and its order lines. (b) An order line and the product it is for. (c) `CardPayment` and `Payment`. (d) A team and its players, who can move to another team.

<details>
<summary>Answer</summary>

(a) Composition: a line has no life outside its order. (b) Association: the product exists in the catalogue on its own. (c) Inheritance: a card payment *is a* payment. (d) Aggregation: the team holds players, but a player outlives a team.

</details>

### 3. The change request

Marketing wants **Rs 200 off orders of Rs 1,500 or more**. Add it to the cart design. Which existing class do you change?

<details>
<summary>Answer</summary>

None. Add one class:

````carousel

```python
from abc import ABC, abstractmethod


class Discount(ABC):  # the interface from the cart program
    @abstractmethod
    def amount(self, cart):
        """How much to take off, in paise."""


class FlatOff(Discount):
    def __init__(self, off, minimum=0):
        self.off = off
        self.minimum = minimum

    def amount(self, cart):
        subtotal = cart.subtotal()
        if subtotal < self.minimum:
            return 0
        return min(self.off, subtotal)  # never more than the cart is worth


class FakeCart:  # just enough of a cart to try the rule on its own
    def __init__(self, subtotal):
        self._subtotal = subtotal

    def subtotal(self):
        return self._subtotal


rule = FlatOff(20000, minimum=150000)  # Rs 200 off orders of Rs 1500 or more
for subtotal in (100000, 164950, 150000):
    print(subtotal, "->", rule.amount(FakeCart(subtotal)))
```

```text
100000 -> 0
164950 -> 20000
150000 -> 20000
```

<!-- slide -->

```javascript
class Discount { // the interface from the cart program
  amount(cart) {
    throw new Error(`${this.constructor.name} must say how much it takes off ${cart}`);
  }
}

class FlatOff extends Discount {
  constructor(off, minimum = 0) {
    super();
    this.off = off;
    this.minimum = minimum;
  }

  amount(cart) {
    const subtotal = cart.subtotal();
    if (subtotal < this.minimum) return 0;
    return Math.min(this.off, subtotal); // never more than the cart is worth
  }
}

class FakeCart { // just enough of a cart to try the rule on its own
  constructor(subtotal) {
    this.value = subtotal;
  }

  subtotal() {
    return this.value;
  }
}

const rule = new FlatOff(20000, 150000); // Rs 200 off orders of Rs 1500 or more
for (const subtotal of [100000, 164950, 150000]) {
  console.log(subtotal, '->', rule.amount(new FakeCart(subtotal)));
}
```

```text
100000 -> 0
164950 -> 20000
150000 -> 20000
```

````

Two more things this answer shows. The boundary case (exactly Rs 1,500) was decided and tested, not left to chance. And because `FlatOff` only needs something with a `subtotal()` method, it can be tried with a tiny fake cart: a design built on interfaces is also easier to test.

</details>

### 4. One more reason to change

The finance team wants a monthly report of how much each offer gave away. A teammate adds `monthly_report()` to `Cart`. What is wrong, and where should it go?

<details>
<summary>Answer</summary>

The cart changes when shopping rules change; the report changes when finance asks for a new column. Two reasons to change, two groups of people asking: that breaks the single responsibility principle. Record what each order's discounts gave away when it is placed, and put the report in its own class that reads those orders.

</details>

### 5. Draw it first

Before you open the editor, draw the class diagram for the [Parking Lot, Step 1](/practice/code/lld-parking-lot-1/) problem from its statement: the classes, one line each for their jobs, and the relationships. Then solve it, then read steps 2 and 3, which are change requests on your own code.

<details>
<summary>What to look for in your diagram</summary>

A lot that owns its spots (composition), spots that come in sizes, a vehicle with a size, a ticket that ties a vehicle to a spot and an entry time, and the fee worked out from the ticket. Step 2 asks for pricing that can change without editing the lot: if your fee is already its own object behind an interface, step 2 is a new class; if it is a formula inside the lot, step 2 is surgery.

</details>

> [!check]
> - I can say what a class, an object, a responsibility and an interface are
> - I can turn requirements into classes and methods, and find the hidden class
> - I can read and draw composition, association, aggregation and inheritance
> - I can add a rule to a design without editing the classes that already work
> - I know what an LLD interviewer looks for, and how to use 45 minutes

## Project: grow the cart

Take the cart program and make it yours:

1. Add `FlatOff` from exercise 3 and a fourth offer of your own (a coupon code that works once per shopper).
2. Decide the stacking rule: do percentage offers apply before or after item offers? Make the order a choice the business can change without editing `Cart` (hint: who should own the list of discounts and their order?).
3. Write tests with the built-in test tool (Python's `unittest`, or Node's [`node:test`](https://nodejs.org/api/test.html)): an empty cart, a quantity of zero, a discount bigger than the order, the exact boundary of each minimum.
4. Draw the final class diagram, and compare it with the first one. What did each requirement add?

Then try the same ideas on the judge: [Checkout with Pluggable Discounts](/practice/code/lld-checkout-discounts/) is this lecture's cart, with tests.

## Interview questions

> [!interview] "Design a shopping cart that supports discounts."
> Start with questions: which kinds of discount, can they stack and in what order, are prices per unit, which currency. Then the classes (product, cart, line, discount), with the discount as an interface because new offers will come, money in whole paise or cents, and a short walk through a change request to show the design holds.

> [!interview] "Why an interface for discounts, and not an if/elif on the type?"
> Because the requirements say new kinds will keep coming. With an interface each new kind is a new class, and the cart, which every checkout depends on, is not edited or retested. Where nothing varies, an `if` is simpler, and saying so shows judgement.

> [!interview] "Composition or inheritance?"
> Inheritance for a true *is a* relationship where the subclass can stand in anywhere the parent is expected (a `PercentOff` is a `Discount`). Composition for *has a* (a cart has lines). When in doubt, composition: it couples less, and the parts can be swapped.

## Quiz

1. What is low-level design mostly about?
   - A) Which servers and databases a system uses
   - B) Which classes exist, what each is responsible for, and how they depend on each other
   - C) The colours and layout of the user interface
   - D) How fast the code runs
2. In the cart, why does `Cart` hold a list of `Discount` objects instead of checking discount types?
   - A) Lists are faster than if statements
   - B) Python requires it
   - C) So that a new kind of discount is a new class, and the cart does not change
   - D) So that discounts can be saved to a file
3. An order line has no life outside its order. Which relationship is that?
   - A) Association
   - B) Aggregation
   - C) Composition
   - D) Inheritance
4. Why keep money in whole paise or cents?
   - A) Floats cannot store most decimal fractions exactly, so totals drift
   - B) Integers use less memory
   - C) Banks require it by law
   - D) It makes prices easier to read
5. "Gather together the things that change for the same reasons. Separate those things that change for different reasons." Which principle is that?
   - A) Open/closed
   - B) Single responsibility
   - C) Composition over inheritance
   - D) Encapsulation
6. In a machine coding round, which is the most damaging?
   - A) Using a dictionary instead of a list
   - B) Asking two questions about requirements
   - C) Code that does not run at the end
   - D) Drawing the class diagram by hand

<details>
<summary>Show Answer Key</summary>

1. **B**: LLD is the inside of one component: its classes, their jobs and their relationships.
2. **C**: the cart depends on the interface, so new offers are added without editing it (the open/closed principle).
3. **C**: composition is ownership; the part goes when the whole goes.
4. **A**: `0.1 + 0.2` is not exactly `0.3` in floating point; whole numbers of the smallest unit are exact.
5. **B**: it is Robert C. Martin's phrasing of the single responsibility principle.
6. **C**: machine coding rounds expect working code; the rest are fine or even good.

</details>

## Glossary

- **Low-level design (LLD):** the classes inside one component, what each is responsible for, and how they depend on each other.
- **Class:** a kind of thing a program knows about, with its data and what it can do. **Object:** one particular thing of that kind.
- **Responsibility:** the one job a class does, and the data it owns to do it.
- **Interface:** a promise of what something can do, without saying how; in Python usually an abstract base class, in JavaScript a base class whose methods throw until a subclass replaces them, in TypeScript an `interface`.
- **Encapsulation:** keeping a class's data behind its methods, so its rules are checked in one place.
- **Polymorphism:** calling the same method on different kinds of object, each answering in its own way.
- **Composition:** a whole that owns its parts; the parts do not outlive it.
- **Association:** one object refers to another that exists on its own.
- **Open/closed principle:** code open to extension (new classes) but closed to modification (working classes stay as they are).
- **Single responsibility principle:** a class should have one reason to change.
- **Machine coding round:** an interview round in which you write a small working system, often with a change request at the end.

## Practice problems for this lecture

The problem map sets no problems for this lecture: days 3 and 4 are for the exercises above and the project. These problems on the site practise exactly what it teaches, easiest first:

| Problem | Level | |
|---|---|---|
| Shopping Cart: a `Cart` class with add, remove and totals | Beginner | [Solve it now](/practice/code/shopping-cart/) |
| Discounts and Polymorphism: subclasses that override one method | Beginner | [Solve it now](/practice/code/oop-discount-polymorphism/) |
| Checkout with Pluggable Discounts: this lecture's design, with tests | Intermediate | [Solve it now](/practice/code/lld-checkout-discounts/) |
| SOLID OCP: Extensible Discount Registry | Intermediate | [Solve it now](/practice/code/python-solid-strategy-registry/) |
| Parking Lot, Step 1: Spots and Fees (then steps 2 and 3: change requests) | Intermediate | [Solve it now](/practice/code/lld-parking-lot-1/) |

For the conversation itself, the [Design mock interview](/practice/design-mock/) has timed LLD prompts (a parking lot, an LRU cache, Splitwise and more) with a diagram board and a rubric.

## Go deeper on the site

- [OOP foundations and UML](../../../lld/02-oop-foundations-and-uml/README.md) and [dependency, association, aggregation and composition](../../../lld/33-uml-class-diagram-relationships/02-dependency-association-aggregation-composition/README.md)
- [From requirements to class diagrams](../../../lld/11-requirements-to-class-diagrams/README.md)
- [The single responsibility principle](../../../lld/34-solid-in-depth/01-single-responsibility-principle/README.md) and [the open/closed principle](../../../lld/34-solid-in-depth/02-open-closed-principle/README.md)
- [The LLD interview playbook](../../../lld/21-lld-interview-playbook/README.md)
- [Parking lot and elevator](../../../lld/12-parking-lot-and-elevator/README.md), two classic LLD questions designed in full

## Further reading & sources

- [abc: Abstract Base Classes](https://docs.python.org/3/library/abc.html) - the Python standard library module for writing interfaces; a class with abstract methods cannot be made into an object until they are filled in.
- [dataclasses](https://docs.python.org/3/library/dataclasses.html) - the decorator behind `Product` and `CartLine`, including `frozen=True`.
- [Floating-Point Arithmetic: Issues and Limitations](https://docs.python.org/3/tutorial/floatingpoint.html) and [decimal](https://docs.python.org/3/library/decimal.html) - why `0.1 + 0.2` is not `0.3`, and the exact alternative.
- [Private class fields](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Classes/Private_properties) and [new.target](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/new.target) (MDN) - the two JavaScript features the JavaScript version of the cart uses for privacy and for the discount interface.
- [The Single Responsibility Principle](https://blog.cleancoder.com/uncle-bob/2014/05/08/SingleReponsibilityPrinciple.html) - Robert C. Martin on what "one reason to change" means: the reasons are people.
- [Open-closed principle](https://en.wikipedia.org/wiki/Open%E2%80%93closed_principle) and [Composition over inheritance](https://en.wikipedia.org/wiki/Composition_over_inheritance) - the two ideas behind the discount interface, with their history.
- [UML as Sketch](https://martinfowler.com/bliki/UmlAsSketch.html) - Martin Fowler on using UML to communicate, which is how an interview uses it.
- [Tell Don't Ask](https://martinfowler.com/bliki/TellDontAsk.html) - Fowler on keeping data and the behaviour on it together, as `CartLine.subtotal()` does.
- [Class diagrams in Mermaid](https://mermaid.js.org/syntax/classDiagram.html) - the syntax used for the diagram above, to draw your own.

## Next

Previous: [High-Level Design: The Basics](../02-high-level-design-the-basics/README.md) · Next: [Introduction to Problem Solving](../../02-problem-solving-foundations-1/01-introduction-to-problem-solving/README.md), the first lecture of track 02 · Track overview: [Track: Introduction](../README.md)
