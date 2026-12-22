# Tries 1

<!-- hero: tree -->
**Track 06: Advanced DSA 3 · Lecture 66 of 182 · Day 68** · Prerequisites: [Problems on Trees 2](../06-problems-on-trees-2/README.md) and [Tree traversals](../../05-advanced-dsa-2/14-trees-1/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/06-advanced-dsa-3/07-tries-1.pdf) (9 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. A terminal flag records a complete word.
> 2. Count each addition at the root and along its path.
> 3. Cache the best k references at each prefix.
> 4. Finish all insertions before checking uniqueness.
> 5. Accept only a terminal reached with one changed letter.

## Roadmap

A search box offers car, cart and cat as soon as you type ca. The spelling checker underlines ca. Both tools read the same dictionary. Which piece of information lets them disagree?

> [!key] A trie shares the spelling of a prefix across many entries. Each node represents the characters consumed so far. What you store there determines whether you can answer membership, counts or ranked suggestions.

![Shared dictionary paths. ∅ connects to c. c connects to ca. ca connects to car. ca connects to cat. car connects to cart.](images/overview.svg)

*ca has three completions. car is also a word.*

## Tell a word from a prefix

### By hand

In a dictionary containing only cart and cat, is car a word? What changes when car is inserted?

<details><summary>Reveal the reasoning</summary>

The path exists, but its endpoint is unmarked. Insert car by setting its flag. Keep the edge to cart.

</details>

### Step 1 · Start with a direct approach

A list scan compares each candidate. A hash set is a good exact lookup baseline, but it cannot enumerate all completions directly.

### Step 2 · A terminal flag records a complete word

Start at the empty root. Create a child for each missing character on insertion. Mark only the last node. On lookup follow existing children without creating any. The empty word ends at the root.

| Input | Path exists | Terminal after adding car |
| --- | --- | --- |
| ca | yes | no |
| car | yes | yes |
| cart | yes | yes |
| cap | no | — |

For S characters and m words, building costs O(S + m) expected time with hash maps. Lookup takes O(L + 1) for L letters. At most S + 1 nodes are needed.

Try ca and car. The paths both exist. Watch the terminal flag at the final node.

<!-- play: trie-words -->

### Run the example

````carousel

```python
def spell(words, queries):
    root = {}
    for word in words:
        p = root
        for ch in word:
            p = p.setdefault(ch, {})
        p['#'] = True
    out = []
    for query in queries:
        p = root
        for ch in query:
            if ch not in p:
                break
            p = p[ch]
        else:
            out.append('#' in p)
            continue
        out.append(False)
    return out
print(spell(["car","cart","cat"], ["ca","car","cap"]))
print(spell([""], [""]), spell([], ["a"]), spell(["car"], ["", "c", "cars"]))
```

```text
[False, True, False]
[True] [False] [False, False, False]
```

<!-- slide -->

```javascript
function spell(words, queries) {
  const root = {};
  for (const word of words) {
    let p = root;
    for (const ch of word) p = (p[ch] ??= {});
    p.end = true;
  }
  return queries.map(word => {
    let p = root;
    for (const ch of word) {
      p = p[ch];
      if (!p) return false;
    }
    return !!p.end;
  });
}
console.log(JSON.stringify(spell(["car","cart","cat"], ["ca","car","cap"])));
console.log(JSON.stringify([spell([""], [""]), spell([], ["a"]), spell(["car"], ["", "c", "cars"])]));
```

```text
[false,true,false]
[[true],[false],[false,false,false]]
```

````

[Solve Spelling Checker in the Practice Center](/practice/code/spelling-checker/)

## Count live contacts

### By hand

Add car, cart, car and cat. What are the counts for ca, car and the empty prefix?

<details><summary>Reveal the reasoning</summary>

4, 3 and 4. The two copies of car count independently, and cart also starts with car.

</details>

### Step 1 · Start with a direct approach

Checking all m names on each query can cost O(mL) character comparisons even if there are no matches.

### Step 2 · Count each addition at the root and along its path

Increment the root once per addition and then every visited child. A find returns the final count, or zero on the first missing edge. Never change the index during a read.

![Both copies of car and the longer word cart contribute to the same node.](images/counts.svg)

*Both copies of car and the longer word cart contribute to the same node.*

| Add | Root | ca | car | cart |
| --- | --- | --- | --- | --- |
| car | 1 | 1 | 1 | 0 |
| cart | 2 | 2 | 2 | 1 |
| car | 3 | 3 | 3 | 1 |
| cat | 4 | 4 | 3 | 1 |

Each update or lookup takes expected O(L + 1) time. Counts need one extra integer per node. An ending counter would answer how many contacts are named exactly car.

### Run the example

````carousel

```python
def contacts(operations):
    root, out = {}, []
    for op, text in operations:
        p = root
        if op == 'add':
            for ch in '^' + text:
                p = p.setdefault(ch, {})
                p['#'] = p.get('#', 0) + 1
        else:
            for ch in '^' + text:
                p = p.get(ch, {})
            out.append(p.get('#', 0))
    return out
print(contacts([["add","car"],["add","cart"],["find","ca"]]))
print(contacts([["add","car"],["add","car"],["find","car"],["find","c"],["find","dog"],["find",""]]))
```

```text
[2]
[2, 2, 0, 2]
```

<!-- slide -->

```javascript
function contacts(operations) {
  const root = {count: 0}, out = [];
  for (const [op, text] of operations) {
    let p = root;
    if (op === "add") {
      p.count++;
      for (const ch of text) {
        p = (p[ch] ??= {count: 0});
        p.count++;
      }
    } else {
      for (const ch of text) p = p?.[ch];
      out.push(p?.count ?? 0);
    }
  }
  return out;
}
console.log(JSON.stringify(contacts([["add","car"],["add","cart"],["find","ca"]])));
console.log(JSON.stringify(contacts([["add","car"],["add","car"],["find","car"],["find","c"],["find","dog"],["find",""]])));
```

```text
[2]
[2,2,0,2]
```

````

[Solve Contact Finder in the Practice Center](/practice/code/contact-finder/)

## Cache ranked completions

### By hand

Weights are car 6, cart 9 and cat 9. Which two appear for ca? What about car?

<details><summary>Reveal the reasoning</summary>

For ca the tie puts cart before cat. For car the matches are cart then car. A complete word can have a lower rank than its extension.

</details>

### Step 1 · Start with a direct approach

Walking every descendant and sorting all r matches takes O(r log r) ranking comparisons after enumeration. The empty prefix can expose the entire catalog.

### Step 2 · Cache the best k references at each prefix

For a static dictionary sort once by descending weight and ascending spelling. Insert in that order and append a reference to each visited list until it holds k entries. Include the root. Continue descending even when an ancestor is full.

| Insert | Root top two | car top two |
| --- | --- | --- |
| cart | cart | cart |
| cat | cart cat | cart |
| car | cart cat | cart car |

For m entries and S characters, construction uses O(m log m) comparisons plus O(S) expected traversal. A lookup costs O(L + k) for references. Storing at most k references per node trades memory for speed.

### Run the example

````carousel

```python
def suggest(entries, prefixes, k):
    root = {}
    for word, weight in sorted(entries, key=lambda e: (-e[1], e[0])):
        p = root
        for ch in '^' + word:
            p = p.setdefault(ch, {})
            best = p.setdefault('#', [])
            if len(best) < k:
                best.append(word)
    answers = []
    for prefix in prefixes:
        p = root
        for ch in '^' + prefix:
            p = p.get(ch, {})
        answers.append(list(p.get('#', [])))
    return answers
print(suggest([["car",6],["cart",9],["cat",9]], ["ca","car"], 2))
print(suggest([["car",6],["cart",9],["cat",9]], ["x","c","cat"], 5))
```

```text
[['cart', 'cat'], ['cart', 'car']]
[[], ['cart', 'cat', 'car'], ['cat']]
```

<!-- slide -->

```javascript
function suggest(entries, prefixes, k) {
  const root = {top: []};
  const ranked = [...entries].sort(([a,x],[b,y]) =>
    y - x || (a < b ? -1 : a > b ? 1 : 0));
  for (const [word] of ranked) {
    let p = root;
    if (p.top.length < k) p.top.push(word);
    for (const ch of word) {
      p = (p[ch] ??= {top: []});
      if (p.top.length < k) p.top.push(word);
    }
  }
  return prefixes.map(prefix => {
    let p = root;
    for (const ch of prefix) p = p?.[ch];
    return p?.top.slice() ?? [];
  });
}
console.log(JSON.stringify(suggest([["car",6],["cart",9],["cat",9]], ["ca","car"], 2)));
console.log(JSON.stringify(suggest([["car",6],["cart",9],["cat",9]], ["x","c","cat"], 5)));
```

```text
[["cart","cat"],["cart","car"]]
[[],["cart","cat","car"],["cat"]]
```

````

[Solve Auto Complete in the Practice Center](/practice/code/auto-complete/)

## Find the first unique prefix

### By hand

What distinguishes car, cart and cat?

<details><summary>Reveal the reasoning</summary>

No prefix isolates car from cart. Only cart singles out cart. The shortest unique prefix of cat is cat.

</details>

### Step 1 · Start with a direct approach

Compare each word with every other word to find the longest shared beginning. A large common prefix makes each pair expensive.

### Step 2 · Finish all insertions before checking uniqueness

Insert every distinct word before answering. Walk each word again and stop at the first count of one. If the final node is still shared, record None. Keep the original input order.

| Word | Counts in path order | Result |
| --- | --- | --- |
| car | 3 3 2 | None |
| cart | 3 3 2 1 | cart |
| cat | 3 3 1 | cat |

Both passes together cost expected O(S) time and space. Testing uniqueness during insertion is premature because later words can share the same path.

### Run the example

````carousel

```python
def unique_prefixes(words):
    root = {}
    for word in words:
        p = root
        for ch in word:
            p = p.setdefault(ch, {})
            p['#'] = p.get('#', 0) + 1
    out = []
    for word in words:
        p = root
        for i, ch in enumerate(word, 1):
            p = p[ch]
            if p['#'] == 1:
                out.append(word[:i])
                break
        else:
            out.append(None)
    return out
print(unique_prefixes(["car","cart","cat"]))
print(unique_prefixes(["dog","dove","duck"]))
```

```text
[None, 'cart', 'cat']
['dog', 'dov', 'du']
```

<!-- slide -->

```javascript
function unique_prefixes(words) {
  const root = {};
  for (const word of words) {
    let p = root;
    for (const ch of word) {
      p = (p[ch] ??= {count: 0});
      p.count++;
    }
  }
  return words.map(word => {
    let p = root;
    for (let i = 0; i < word.length; i++) {
      p = p[word[i]];
      if (p.count === 1) return word.slice(0, i + 1);
    }
    return null;
  });
}
console.log(JSON.stringify(unique_prefixes(["car","cart","cat"])));
console.log(JSON.stringify(unique_prefixes(["dog","dove","duck"])));
```

```text
[null,"cart","cat"]
["dog","dov","du"]
```

````

[Solve Shortest Unique Prefix in the Practice Center](/practice/code/shortest-unique-prefix/)

## Spend exactly one substitution

### By hand

With only cart stored, which of cart, cast, car and coat match after exactly one substitution?

<details><summary>Reveal the reasoning</summary>

Only cast. The exact word spends zero changes, car is too short and coat differs in two positions.

</details>

### Step 1 · Start with a direct approach

Scan every equal-length word, stopping on a second mismatch. This makes a simple reference implementation for testing the trie.

### Step 2 · Accept only a terminal reached with one changed letter

Search states contain the current node, position and whether a change has been used. Before spending it, try matching and differing children. Afterwards follow only the exact character. Accept at the end only with both a terminal and a spent change.

![The only substitution is at the third character. Both strings end together.](images/mismatch.svg)

*The only substitution is at the third character. Both strings end together.*

| Query | Differences | Terminal at equal length | Result |
| --- | --- | --- | --- |
| cart | 0 | yes | false |
| cast | 1 | yes | true |
| car | 0 | no | false |
| coat | 2 | yes | false |

For alphabet size A a direct search can try O(AL) deviations, each followed by up to L exact steps. Worst-case time is O(AL²) with O(L) recursive depth. Shared missing branches often stop much sooner.

### Run the example

````carousel

```python
def one_change(words, queries):
    root = {}
    for word in words:
        p = root
        for ch in word:
            p = p.setdefault(ch, {})
        p['#'] = True
    def match(p, i, used, q):
        if i == len(q):
            return used and '#' in p
        if used:
            return q[i] in p and match(p[q[i]], i+1, True, q)
        return any(match(child, i+1, ch != q[i], q)
                   for ch, child in p.items() if ch != '#')
    return [match(root, 0, False, q) for q in queries]
print(one_change(["cart"], ["cart","cast","car","coat"]))
print(one_change(["book","cart"], ["boot","cook","bock","book","boo","bookk"]))
```

```text
[False, True, False, False]
[True, True, True, False, False, False]
```

<!-- slide -->

```javascript
function one_change(words, queries) {
  const root = {};
  for (const word of words) {
    let p = root;
    for (const ch of word) p = (p[ch] ??= {});
    p.end = true;
  }
  return queries.map(word => {
    function match(p, i, spent) {
      if (i === word.length) return spent && !!p.end;
      if (spent) return !!p[word[i]] && match(p[word[i]], i+1, true);
      for (const ch of Object.keys(p)) {
        if (ch !== "end" && match(p[ch], i+1, ch !== word[i]))
          return true;
      }
      return false;
    }
    return match(root, 0, false);
  });
}
console.log(JSON.stringify(one_change(["cart"], ["cart","cast","car","coat"])));
console.log(JSON.stringify(one_change(["book","cart"], ["boot","cook","bock","book","boo","bookk"])));
```

```text
[false,true,false,false]
[true,true,true,false,false,false]
```

````

[Solve Modified Search in the Practice Center](/practice/code/modified-search/)

## The classic Trie class

Interviews usually ask for the same small interface: `insert`, `search` (a complete word), `starts_with` (any prefix) and sometimes `remove`. A node holds its children and an `end` flag, so no special key can clash with a real character. `remove` clears the flag and then **prunes**: it walks back up and deletes every node that is neither the end of another word nor the parent of another branch. The check at the end performs 3000 random inserts, removals and queries against a plain set and confirms that the node count always equals the number of distinct prefixes.

````carousel

```python
class Node:
    def __init__(self):
        self.kids = {}
        self.end = False


class Trie:
    def __init__(self):
        self.root = Node()
        self.nodes = 1

    def insert(self, word):
        p = self.root
        for ch in word:
            if ch not in p.kids:
                p.kids[ch] = Node()
                self.nodes += 1
            p = p.kids[ch]
        p.end = True

    def _walk(self, text):
        p = self.root
        for ch in text:
            p = p.kids.get(ch)
            if p is None:
                return None
        return p

    def search(self, word):
        p = self._walk(word)
        return p is not None and p.end

    def starts_with(self, prefix):
        return self._walk(prefix) is not None

    def remove(self, word):
        path = [self.root]
        for ch in word:
            nxt = path[-1].kids.get(ch)
            if nxt is None:
                return False
            path.append(nxt)
        if not path[-1].end:
            return False
        path[-1].end = False
        for i in range(len(word), 0, -1):          # prune nodes that no longer lead anywhere
            if path[i].end or path[i].kids:
                break
            del path[i - 1].kids[word[i - 1]]
            self.nodes -= 1
        return True


t = Trie()
words = ["car", "cart", "cat", "dog"]
for w in words:
    t.insert(w)
print(sum(map(len, words)), t.nodes - 1)
print(t.search("car"), t.search("ca"), t.starts_with("ca"), t.starts_with("cb"))
print(t.remove("cart"), t.remove("cart"), t.remove("ca"), t.search("car"), t.nodes - 1)

seed = 7
def rnd(n):
    global seed
    seed = seed * 48271 % 2147483647
    return seed % n

fresh, ref = Trie(), set()
for _ in range(3000):
    w = "".join("ab"[rnd(2)] for _ in range(rnd(4) + 1))
    op = rnd(3)
    if op == 0:
        fresh.insert(w)
        ref.add(w)
    elif op == 1:
        assert fresh.remove(w) == (w in ref)
        ref.discard(w)
    else:
        assert fresh.search(w) == (w in ref)
        assert fresh.starts_with(w) == any(x.startswith(w) for x in ref)
    prefixes = {x[:i] for x in ref for i in range(len(x) + 1)} | {""}
    assert fresh.nodes == len(prefixes)
print("checked 3000 operations")
```

```text
13 8
True False True False
True False False True 7
checked 3000 operations
```

<!-- slide -->

```javascript
class Node {
  constructor() { this.kids = new Map(); this.end = false; }
}
class Trie {
  constructor() { this.root = new Node(); this.nodes = 1; }
  insert(word) {
    let p = this.root;
    for (const ch of word) {
      if (!p.kids.has(ch)) { p.kids.set(ch, new Node()); this.nodes++; }
      p = p.kids.get(ch);
    }
    p.end = true;
  }
  walk(text) {
    let p = this.root;
    for (const ch of text) {
      p = p.kids.get(ch);
      if (!p) return null;
    }
    return p;
  }
  search(word) { const p = this.walk(word); return p !== null && p.end; }
  startsWith(prefix) { return this.walk(prefix) !== null; }
  remove(word) {
    const path = [this.root];
    for (const ch of word) {
      const next = path[path.length - 1].kids.get(ch);
      if (!next) return false;
      path.push(next);
    }
    if (!path[path.length - 1].end) return false;
    path[path.length - 1].end = false;
    for (let i = word.length; i > 0; i--) {
      if (path[i].end || path[i].kids.size) break;
      path[i - 1].kids.delete(word[i - 1]);
      this.nodes--;
    }
    return true;
  }
}
const t = new Trie();
const words = ["car", "cart", "cat", "dog"];
for (const w of words) t.insert(w);
console.log(words.join("").length, t.nodes - 1);
console.log(t.search("car"), t.search("ca"), t.startsWith("ca"), t.startsWith("cb"));
console.log(t.remove("cart"), t.remove("cart"), t.remove("ca"), t.search("car"), t.nodes - 1);

let seed = 7;
const rnd = n => (seed = seed * 48271 % 2147483647) % n;
const fresh = new Trie(), ref = new Set();
for (let i = 0; i < 3000; i++) {
  let w = "";
  for (let j = rnd(4) + 1; j > 0; j--) w += "ab"[rnd(2)];
  const op = rnd(3);
  if (op === 0) { fresh.insert(w); ref.add(w); }
  else if (op === 1) {
    if (fresh.remove(w) !== ref.has(w)) throw Error("remove");
    ref.delete(w);
  } else {
    if (fresh.search(w) !== ref.has(w)) throw Error("search");
    if (fresh.startsWith(w) !== [...ref].some(x => x.startsWith(w))) throw Error("prefix");
  }
  const prefixes = new Set([""]);
  for (const x of ref) for (let k = 0; k <= x.length; k++) prefixes.add(x.slice(0, k));
  if (fresh.nodes !== prefixes.size) throw Error("nodes");
}
console.log("checked 3000 operations");
```

```text
13 8
true false true false
true false false true 7
checked 3000 operations
```

````

Compared with the alternatives:

| Structure | Exact lookup | All words with a prefix | Memory |
|---|---|---|---|
| Hash set of words | O(L) average | Scan every word | One copy of every word |
| Sorted array | O(L log m) by binary search | Binary search, then read the run | One copy of every word |
| Trie with a map per node | O(L) | Walk to the prefix, then enumerate | One node per distinct prefix, plus a map each |
| Trie with 26 slots per node | O(L) | The same | Fast, but 26 slots per node even if only one is used |

A trie wins when many words share prefixes and prefix questions dominate. When only exact lookups matter, a hash set is simpler and smaller.

## Tricks and traps

| Task | Watch for | Rule |
|---|---|---|
| Test membership | Accepting an unfinished prefix | A terminal flag records a complete word. |
| Count matching contacts | Forgetting duplicate records | Count each addition at the root and along its path. |
| Rank suggestions | Stopping descent at a full list | Cache the best k references at each prefix. |
| Find a unique prefix | Assuming every word has one | Finish all insertions before checking uniqueness. |
| Check a near match | Accepting zero changes | Accept only a terminal reached with one changed letter. |

## Cheat sheet

- **Terminal flag.** For S characters and m words, building costs O(S + m) expected time with hash maps. Lookup takes O(L + 1) for L letters. At most S + 1 nodes are needed.
- **Pass count.** Each update or lookup takes expected O(L + 1) time. Counts need one extra integer per node. An ending counter would answer how many contacts are named exactly car.
- **Top k.** For m entries and S characters, construction uses O(m log m) comparisons plus O(S) expected traversal. A lookup costs O(L + k) for references. Storing at most k references per node trades memory for speed.
- **Unique prefix.** Both passes together cost expected O(S) time and space. Testing uniqueness during insertion is premature because later words can share the same path.
- **Mismatch budget.** For alphabet size A a direct search can try O(AL) deviations, each followed by up to L exact steps. Worst-case time is O(AL²) with O(L) recursive depth. Shared missing branches often stop much sooner.

## Practice

**1.** Only song is stored. Which flag should be set at son?

<details><summary>Answer</summary>

Nonterminal. The path exists because song extends it.

</details>

**2.** Which counter answers the empty prefix query?

<details><summary>Answer</summary>

Root pass count. Every inserted record passes the root.

</details>

**3.** Which order permits appending just the first k suggestions?

<details><summary>Answer</summary>

Descending weight then ascending spelling. Filtering a globally ranked sequence preserves the ordering.

</details>

**4.** Only book is stored. Which query is one substitution away?

<details><summary>Answer</summary>

boot. The final character differs and lengths match.

</details>

## Project · Build a shop search box

Build a search box for a small shop. Load car, cart and cat with popularity scores. At every keystroke print exact membership, the number of completions and the top two suggestions. Replay a backspace by keeping a stack of visited nodes. Test ca, car, cart, cap and the empty query.

## Interview questions

> [!interview] Why keep metadata separate from character edges?
> A special dictionary key is safe only when the alphabet excludes it. A node with explicit children and a terminal field still works if punctuation becomes legal.

> [!interview] When should duplicates be ignored?
> Use distinct counts for a dictionary of unique spellings. Confirm whether the terminal was already present before incrementing counts, or deduplicate the input before building.

> [!interview] Why does global sorting work for every prefix?
> Filtering a sorted list preserves relative order. The sequence reaching each node is precisely that filtered list. Appending the first k therefore handles both ties and prefixes with fewer than k matches.

> [!interview] Can a terminal marker serve as the distinguishing character?
> Only when the output alphabet includes a special end symbol. Here answers must be ordinary prefixes of the input, so a shorter word contained in a longer one can have no answer.

> [!interview] How can a static dictionary avoid branching at query time?
> For each position index the word with that character replaced by a wildcard. Store the set of original letters for each pattern. A query succeeds if a pattern holds a different letter. Materializing every pattern can take quadratic character storage per word.

## Quiz

1. What does the trie root represent?
2. What should a failed lookup allocate in the trie?
3. Which relation holds at a node with duplicates?
4. Which order permits appending just the first k suggestions?
5. When should you compute final unique prefixes?
6. What must be true at the end of a one-change search?

<details><summary>Check your answers</summary>

1. The empty prefix. No edge has been consumed yet.
2. No nodes. A read should leave the index unchanged.
3. Pass equals endings plus child passes. Each entry stops here or takes exactly one next edge.
4. Descending weight then ascending spelling. Filtering a globally ranked sequence preserves the ordering.
5. After all insertions. A later word can extend an earlier path.
6. Terminal and one change used. Both equal length and the exact mismatch budget matter.

</details>

[Take the full 16-question quiz with explanations](/practice/quiz/tries-1/)

## Glossary

- **Terminal flag** — A mark saying a complete word ends here.
- **Pass count** — The number of inserted records sharing a prefix.
- **Top k** — The first k entries under a specified ranking.
- **Unique prefix** — A nonempty prefix shared by exactly one distinct input word.
- **Mismatch budget** — The number of character changes still allowed.

## Practice problems for this lecture

| Problem | What to work out | Level | |
|---|---|---|---|
| Spelling Checker | Test membership | Medium | [Solve it now](/practice/code/spelling-checker/) |
| Auto Complete | Rank suggestions | Hard | [Solve it now](/practice/code/auto-complete/) |
| Shortest Unique Prefix | Find a unique prefix | Medium | [Solve it now](/practice/code/shortest-unique-prefix/) |
| Contact Finder | Count matching contacts | Medium | [Solve it now](/practice/code/contact-finder/) |
| Modified Search | Check a near match | Medium | [Solve it now](/practice/code/modified-search/) |

## Go deeper on the site

- [Lecture 66 on the problem map](/practice/problem-map/#lecture-66)
- [Queues and deques](../02-queues-and-deques/README.md)
- [Advanced DSA 3](../README.md)

## Further reading & sources

- [Princeton Algorithms · Tries](https://algs4.cs.princeton.edu/52trie/)

## Next

Previous: [Problems on Trees 2](../06-problems-on-trees-2/README.md) · Next: [Tries 2](../08-tries-2/README.md) · Track overview: [Track: Advanced DSA 3](../README.md)
