# Low-Level Design: The Basics
*design for the change you know is coming*

> [!oneline] low-level design decides which classes live inside one part of a system, what each one is responsible for, and how they depend on each other, so that the next requirement is a new class, not a rewrite.

## From boxes to classes

Lecture 2 drew the system as boxes: load balancer, app servers, cache, database. Low-level design opens one of those boxes and asks what is inside. For a shop's checkout server, the answer is a handful of classes, each with one job, and one place where new rules plug in.

```mermaid
flowchart LR
  subgraph S["Inside one app server"]
    CART["Cart|adds lines up, applies discounts"]:::blue
    LINE["CartLine|a product and how many"]:::blue
    PROD["Product|code, name, price"]:::grey
    DISC["Discount|interface: how much off?"]:::purple
    PO["PercentOff"]:::green
    BX["BuyXGetYFree"]:::green
  end
  CART --> LINE --> PROD
  CART --> DISC
  DISC --- PO
  DISC --- BX
```
Figure: The checkout box from lecture 2, opened. The cart only knows the Discount interface; the kinds of discount plug in below it.

The test of a low-level design is not whether it works today. It is the **change request**: when the business asks for one more thing, how much of the existing code has to be edited, and retested?

## Four words that carry it

| Word | What it means | The question to ask | In the cart |
|---|---|---|---|
| Class | A kind of thing the program knows about: its data and what it can do | What does it know, and what can it do? | `Cart`, `CartLine`, `Product` |
| Object | One particular thing of that kind | Which one? | This shopper's cart |
| Responsibility | The one job a class does, and the data it owns to do it | What is its single reason to change? | The cart adds up lines; a product knows its price |
| Interface | A promise of what something can do, without saying how | Who depends on the promise, and who keeps it? | "A discount can say how much it takes off a cart" |

> [!model] An interface is a job description. "Can drive a forklift, has a licence" says nothing about which person gets the job. The warehouse depends on the description, so any person who meets it can be hired, and a new hire does not change the warehouse.

Some languages have an `interface` keyword (Java, C#, TypeScript). Python writes one as an abstract base class; JavaScript as a base class whose method fails until a subclass replaces it. The idea is the same everywhere: code depends on the promise, not on a particular class.

## From requirements to classes: a method

There is no formula, but a reliable first pass has five steps.

1. **Underline the nouns.** They are candidate classes. Some will merge, some will not need a class yet.
2. **Circle the verbs.** They are candidate methods, and the noun that owns the data a verb needs is usually its home.
3. **Find the hidden class.** A relationship with its own data is a class: "a product *in some quantity*" is a `CartLine`; "a book *lent until a date*" is a `Loan`.
4. **Find what will change.** Look for words like "new kinds", "more", "later", "every few weeks". That is where an interface goes, and nowhere else.
5. **Draw it, then try one change request on the drawing** before you write any code.

> [!worked] A notification service
> *Order updates go to customers by SMS or email. Each customer picks the channels they want. Marketing wants WhatsApp next quarter.*
>
> - **Nouns:** order, update, customer, channel, SMS, email. SMS and email are kinds of channel, not separate ideas.
> - **Verbs:** send an update, pick channels.
> - **Hidden class:** the customer's choice of channels (`Preferences`), and the text being sent (`Message`).
> - **What will change:** the channels ("WhatsApp next quarter"). So channels sit behind an interface, `Notifier`, with one method: `send(customer, message)`.

```pseudo
interface Notifier
    send(customer, message)

class SmsNotifier implements Notifier
    send(customer, message): sms_gateway.text(customer.phone, message.short_text())

class EmailNotifier implements Notifier
    send(customer, message): mail.send(customer.email, message.subject, message.body)

class OrderUpdates
    private notifiers: map from channel name to Notifier     // filled once, at start-up

    notify(order, event):
        message = Message.for(order, event)
        for each channel in order.customer.preferences.channels:
            // one broken channel must never stop the others
            try notifiers[channel].send(order.customer, message)
            if that fails: log it and retry later
```

```mermaid
flowchart TD
  OU["OrderUpdates|who hears what"]:::blue --> N["Notifier|interface: send(customer, message)"]:::purple
  OU --> PR["Preferences|channels a customer chose"]:::grey
  N --- S["SmsNotifier"]:::green
  N --- E["EmailNotifier"]:::green
  N --- W["WhatsAppNotifier|next quarter: one new class"]:::orange
```
Figure: Adding WhatsApp is one new class and one line that registers it. OrderUpdates is not edited.

## Reading a class diagram

An interview needs only a sketch of UML: boxes with the important fields and methods, and four kinds of line. Each line answers a question about how two classes are tied.

| Line | Drawn as | Means | The test | Example |
|---|---|---|---|---|
| Composition | Filled diamond at the whole | The part does not exist without the whole | Delete the whole: do the parts go too? | A cart and its lines |
| Aggregation | Hollow diamond at the whole | The whole uses parts that live on their own | Can the part be shared, or outlive the whole? | A cart and its discounts |
| Association | Plain arrow | One knows about the other | Does it only refer to it? | A line and its product |
| Inheritance | Hollow triangle at the parent | The child *is a* parent, and can stand in for it | Can it go anywhere the parent is expected? | `PercentOff` is a `Discount` |

```mermaid
classDiagram
  direction TB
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
  class Discount {
    <<interface>>
    +amount(cart) int
  }
  class PercentOff {
    +percent
    +minimum
  }
  class BuyXGetYFree {
    +sku
    +buy
    +free
  }
  Cart "1" *-- "0..*" CartLine : holds
  CartLine --> Product : refers to
  Cart o-- "0..*" Discount : applies
  Discount <|.. PercentOff
  Discount <|.. BuyXGetYFree
  class Cart:::blue
  class CartLine:::blue
  class Product:::grey
  class Discount:::purple
  class PercentOff:::green
  class BuyXGetYFree:::green
```
Figure: The cart as a class diagram. The minus sign marks a private field, the plus sign a public one.

## The cart, in pseudocode

Five requirements, as a product manager might write them: a shopper adds products in any quantity and can remove them; each product has a code (SKU), a name and a price; the cart shows a subtotal and a total after discounts; this month's offers are *buy 2 coffee packs, get 1 free* and *10% off orders of Rs 1,000 or more*; marketing adds new kinds of offer every few weeks. The last line decides the design.

```pseudo
class Product                         // never changes once made
    sku, name, price                  // price in paise: 1 rupee = 100 paise

class CartLine
    product, quantity
    subtotal(): return product.price × quantity

interface Discount
    amount(cart)                      // paise to take off; 0 when it does not apply

class Cart
    private lines = map from sku to CartLine
    private discounts = empty list

    add(product, quantity = 1):
        if quantity <= 0: fail "quantity must be positive"
        if lines has product.sku: lines[product.sku].quantity += quantity
        otherwise: lines[product.sku] = new CartLine(product, quantity)

    remove(sku): delete lines[sku]
    apply(discount): discounts.add(discount)
    subtotal(): return the sum of line.subtotal() for each line in lines
    total():
        off = the sum of d.amount(this cart) for each d in discounts
        return the larger of 0 and subtotal() - off      // never below zero
```

And the two discounts. Each knows its own rule; the cart never asks which kind it holds.

```pseudo
class PercentOff implements Discount
    percent, minimum
    amount(cart):
        if cart.subtotal() < minimum: return 0
        return cart.subtotal() × percent div 100      // whole paise, rounded down

class BuyXGetYFree implements Discount
    sku, buy, free
    amount(cart):
        line = cart.line(sku)
        if line is missing: return 0
        groups = line.quantity div (buy + free)       // complete "buy 2, get 1" sets
        return groups × free × line.product.price
```

> [!worked] Three coffee packs and a mug
> Coffee is Rs 450 (45,000 paise), the mug Rs 299.50 (29,950 paise). Three packs and one mug: 3 × 45,000 + 29,950 = **164,950 paise**, Rs 1,649.50.
>
> - **Buy 2, get 1 free:** 3 div (2 + 1) = 1 complete set, so 1 × 1 × 45,000 = 45,000 off.
> - **10% off over Rs 1,000:** the subtotal is over 100,000 paise, so 164,950 × 10 div 100 = 16,495 off.
> - **Total:** 164,950 − 45,000 − 16,495 = **103,455 paise**, Rs 1,034.55.
>
> One question is hiding here: both discounts are worked out on the full subtotal. Should the 10% apply before or after the free coffee? That is a business rule, not a coding one. Notice it, and ask.

## Money is whole numbers

Computers store most decimal fractions inexactly. In both Python and JavaScript, numbers with a point are 64-bit binary floating point, so `0.1 + 0.2` is `0.30000000000000004`, not `0.3`. One paisa of error per order becomes real money across millions of orders, and a total that does not equal the sum of its lines fails an audit.

| Way to keep money | Exact? | Note |
|---|---|---|
| Floating point (`0.1`, `299.5`) | No | Fine for a chart, never for a bill |
| Whole numbers of the smallest unit (paise, cents) | Yes | Simple and fast; what the cart does |
| A decimal type (Python's `decimal`, a database `DECIMAL`) | Yes | Useful for rates and currencies with odd units |

Whole numbers move the problem to one place: **rounding**, when a rule divides. 10% of 164,955 paise is 16,495.5. Rounded down, the discount is 16,495; rounded half to even, or half up, it is 16,496. None is wrong, but the business must choose, and the code must do the same thing every time. Write the rule down, put it in one function, and test the half-paisa case.

## The change request

Marketing asks for **Rs 200 off orders of Rs 1,500 or more**. Here are two designs meeting it.

```pseudo
// Design A: the cart knows every kind of discount
function cart_total(subtotal, discounts):
    total = subtotal
    for each (kind, value) in discounts:
        if kind == "percent": total = total - subtotal × value div 100
        else if kind == "flat": total = total - value      // the new offer: edit here
        // every new kind of offer means another branch, here, inside the cart
    return the larger of 0 and total

// Design B: the cart knows only the Discount interface
class FlatOff implements Discount                           // the whole change
    off, minimum
    amount(cart):
        if cart.subtotal() < minimum: return 0
        return the smaller of off and cart.subtotal()      // never more than the cart
```

```mermaid
flowchart LR
  subgraph A["Design A: if and else"]
    A1["New offer"]:::orange --> A2["Edit the cart's total|every checkout runs it"]:::pink --> A3["Retest every old offer"]:::pink
  end
  subgraph B["Design B: interface"]
    B1["New offer"]:::orange --> B2["Add class FlatOff"]:::green --> B3["Test FlatOff on its own"]:::green
  end
```
Figure: The same request, two costs. Design B never touches the code every checkout depends on.

Design A is shorter for two rules, and if the requirements said "these two offers, forever", it would be the better choice. But requirement 5 says new offers keep coming. With design B each one is a new class, tested on its own with a tiny fake cart (anything with a `subtotal()`), and the cart is not edited. That is the **open/closed principle**: open to extension, closed to modification.

## Three principles, and when not to use them

| Principle | In one sentence | The test question |
|---|---|---|
| Single responsibility | A class should have one reason to change | Which group of people would ask for a change to it? |
| Open/closed | Add behaviour by adding code, not by editing working code | Does the next requirement mean a new class, or edits all over? |
| Composition over inheritance | Hold an object to use it; inherit only for a true *is a* | Can the child stand in everywhere the parent is expected? |

Robert C. Martin puts the first as: gather together the things that change for the same reasons, and separate the things that change for different reasons. A `Cart` that also prints invoices and writes reports has three groups of people asking for changes, so every change risks the other two.

**Judgement matters as much as the principles.** An interface where nothing will ever vary is just one more file to read. Add one where the requirements say change is coming, and say why. In an interview, "I would keep this as a plain `if` because there are only ever two cases" is a strong answer, not a weak one.

## Rules that must always hold

An **invariant** is something that must be true of an object at every moment: a cart line's quantity is positive; a total is never negative; a discount never takes off more than the cart is worth. Encapsulation is how you keep invariants: the data is private, and the only way to change it is through methods that check the rule.

| Invariant | Where it is kept |
|---|---|
| Quantity is positive | `Cart.add` refuses zero or less |
| The total is never below zero | `Cart.total` takes the larger of 0 and the result |
| A discount is never more than the cart | Each discount caps its own amount |
| Prices never change inside an order | `Product` cannot be changed once made |

If any code can reach into the cart and set `quantity = -3`, no check in `add` can save you. That is why the fields are private: in Python by convention (a leading underscore), in JavaScript truly (a `#` field that code outside the class cannot read).

## The LLD round

It comes in two common forms, and the recruiter can tell you which.

- **Object-oriented design** (about 45 to 60 minutes): a short prompt ("design a parking lot"), a conversation, a class diagram, and the key methods in code.
- **Machine coding** (often 60 to 120 minutes): a small working system, sometimes with tests, and often a change request near the end.

A plan for 45 minutes: 5 on requirements, 10 on classes and the diagram, 20 on the core code, 5 on a change request, 5 on tests and edge cases. What the interviewer is watching:

| They watch | A strong signal | A weak signal |
|---|---|---|
| Requirements | Asks, writes the answers down, agrees what is out of scope | Types in the first minute |
| Classes | Each has one clear job, with its data and behaviour together | One giant class, or bags of fields and one "manager" |
| Interfaces | Exactly where the requirements say new kinds will come | `if kind == ...` chains, or interfaces for things that never change |
| Correctness | Empty cart, zero quantity, discount bigger than the order, rounding | Only the happy path |
| The change request | A new class and a line of wiring | Edits all over |
| Talking | Says why at each choice, and what was traded away | Silent, or names patterns without reasons |

> [!mistakes]
> - Starting from a pattern ("this needs a Strategy") instead of from what will change.
> - A god class: the cart that also emails, saves and reports.
> - Inheriting to reuse code: a `Cart` that is a list gains `sort` and `clear` it should never offer.
> - Money as floating point, or rounding scattered across the code.
> - Interfaces everywhere, including for things that never vary.
> - Skipping the edge cases: an empty cart, a zero quantity, a discount bigger than the order.

> [!say] "I would ask what kinds of discount there are, whether they stack and in what order, and the currency. Then four classes: Product, CartLine, Cart, and Discount as an interface, because new offers keep coming. Money in whole paise, with one rounding rule. For a new offer I add a class; the cart, which every checkout depends on, is not edited or retested."

## Key terms

- **Low-level design (LLD):** the classes inside one part of a system, their jobs and their dependencies.
- **Class / object:** a kind of thing / one particular thing of that kind.
- **Responsibility:** the one job a class does, and the data it owns to do it.
- **Interface:** a promise of what something can do, without saying how.
- **Polymorphism:** calling the same method on different classes, each answering in its own way.
- **Encapsulation:** private data, changed only through methods that keep the rules.
- **Invariant:** a rule that must hold for an object at every moment.
- **Composition / aggregation:** a whole that owns its parts / one that uses parts living on their own.
- **Association:** one class refers to another.
- **Inheritance:** a child class that *is a* kind of its parent.
- **Single responsibility principle:** one reason to change per class.
- **Open/closed principle:** extend by adding code, not by editing working code.

## Interview questions

### What is low-level design? {basic}
Deciding which classes exist inside one part of a system, what each is responsible for, and how they depend on each other, so the code is correct now and easy to change later.

### What is the difference between a class and an object? {basic}
A class is the kind of thing (a `Cart`: what any cart knows and can do). An object is one particular thing of that kind: this shopper's cart, with these lines in it.

### What is a good responsibility for a class? {basic}
One job, with the data it needs to do it, and one reason to change. If two different groups of people would ask for changes to it, it is two classes.

### When do you add an interface? {tricky}
Where the requirements say new kinds will keep coming (offers, payment methods, channels). Not everywhere: an interface where nothing varies is cost with no benefit, and saying so shows judgement.

### Composition or inheritance? {tricky}
Inheritance only for a true *is a*, where the child can stand in anywhere the parent is expected. Composition for *has a*. When unsure, composition: it couples less, and parts can be swapped.

### Design a shopping cart with discounts. {scenario}
Ask which discounts, whether they stack and in what order, and the currency. Then Product, CartLine, Cart and a Discount interface; money in whole paise; one rounding rule; and a short walk through a change request to show the design holds.

### Why not an if and else on the type of discount? {tricky}
Because each new offer would mean editing the cart's total, which every checkout runs through, and retesting all the old offers. With an interface each offer is a new class, tested alone.

### Should money be a floating-point number? {tricky}
No. Floating point cannot hold most decimal fractions exactly (`0.1 + 0.2` is not `0.3`). Use whole numbers of the smallest unit, or a decimal type, and choose one rounding rule.

### A teammate adds monthly_report() to Cart. What do you say? {scenario}
The cart changes when shopping rules change; the report changes when finance wants a new column. Two reasons to change: record what each order's discounts gave away, and put the report in its own class.

### Marketing wants Rs 200 off orders of Rs 1,500 or more. What changes? {scenario}
Nothing that exists. Add one class, `FlatOff`, that implements `Discount`, caps the amount at the cart's value, and is tested at exactly Rs 1,500.

### A library lends books to members for 14 days. Which class is hidden? {scenario}
`Loan`: "lends", "14 days" and "late" all describe a loan, which ties a copy of a book to a member with a borrowed date and a due date.

### Do you start a design from a pattern? {tricky}
No. Start from what will change, and the structure follows. The discount interface is what books call the Strategy pattern, but you reach it by asking "what varies?", not by picking from a catalogue.

> [!cheat]
> - LLD is the inside of one box: classes, jobs, dependencies.
> - Nouns become classes, verbs become methods; find the hidden class.
> - Put an interface exactly where new kinds will come, and nowhere else.
> - Composition for *has a*, inheritance only for a true *is a*.
> - Money in whole paise or cents, with one rounding rule.
> - Keep invariants with private data and checking methods.
> - Judge a design by the change request: a new class, or edits all over?

**Further reading:** Martin Fowler, "UML as Sketch" · Robert C. Martin, "The Single Responsibility Principle" (2014) · Wikipedia, "Open–closed principle" and "Composition over inheritance" · Python tutorial, "Floating-Point Arithmetic: Issues and Limitations" · MDN, "Private properties" (JavaScript `#` fields).
