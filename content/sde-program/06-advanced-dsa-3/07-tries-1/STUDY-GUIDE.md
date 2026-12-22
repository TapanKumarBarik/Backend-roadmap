# Tries 1
*What happens after the second keystroke?*

> [!oneline] A trie shares the spelling of a prefix across many entries. Each node represents the characters consumed so far. What you store there determines whether you can answer membership, counts or ranked suggestions.

## What happens after the second keystroke?

A search box offers car, cart and cat as soon as you type ca. The spelling checker underlines ca. Both tools read the same dictionary. Which piece of information lets them disagree?

```mermaid
flowchart TD
  N0["∅"]:::green --> N1["c"]:::green
  N1 --> N2["ca"]:::green
  N2 --> N3["car"]:::blue
  N2 --> N4["cat"]:::blue
  N3 --> N5["cart"]:::blue
```
Figure: Shared dictionary paths. ca has three completions. car is also a word.

In a dictionary containing only cart and cat, is car a word? What changes when car is inserted?

The path exists, but its endpoint is unmarked. Insert car by setting its flag. Keep the edge to cart.

## 1 · Tell a word from a prefix

A list scan compares each candidate. A hash set is a good exact lookup baseline, but it cannot enumerate all completions directly.

Start at the empty root. Create a child for each missing character on insertion. Mark only the last node. On lookup follow existing children without creating any. The empty word ends at the root.

| Input | Path exists | Terminal after adding car |
| --- | --- | --- |
| ca | yes | no |
| car | yes | yes |
| cart | yes | yes |
| cap | no | — |

For S characters and m words, building costs O(S + m) expected time with hash maps. Lookup takes O(L + 1) for L letters. At most S + 1 nodes are needed.

> [!worked] Test membership
> A dictionary accepts the empty string, tea and team. Remove tea while preserving team. Trace which flags and links should survive.
>
> | Prefix | Before | After |
> | --- | --- | --- |
> | empty | terminal | terminal |
> | t | path | path |
> | tea | terminal | path |
> | team | terminal | terminal |

Clearing a terminal never removes a longer word. To release memory walk back toward the root, deleting a child only while it has neither children nor an endpoint. Stop at the first shared node. A duplicate-aware version stores the number of endings.

```pseudo
p = root
for ch in word
    if ch absent from p.children return false
    p = p.children[ch]
if p is unmarked return false
unmark p
prune unused suffix from bottom up
return true
```

## 2 · Count live contacts

Add car, cart, car and cat. What are the counts for ca, car and the empty prefix?

4, 3 and 4. The two copies of car count independently, and cart also starts with car.

Checking all m names on each query can cost O(mL) character comparisons even if there are no matches.

Increment the root once per addition and then every visited child. A find returns the final count, or zero on the first missing edge. Never change the index during a read.

| Add | Root | ca | car | cart |
| --- | --- | --- | --- | --- |
| car | 1 | 1 | 1 | 0 |
| cart | 2 | 2 | 2 | 1 |
| car | 3 | 3 | 3 | 1 |
| cat | 4 | 4 | 3 | 1 |

Each update or lookup takes expected O(L + 1) time. Counts need one extra integer per node. An ending counter would answer how many contacts are named exactly car.

> [!worked] Count matching contacts
> A customer requests removal of one copy of ana. Your index holds ana twice, an and ann once each. A second service asks to remove a, which is only a prefix.
>
> | Operation | Root | an | ana | Ends at an |
> | --- | --- | --- | --- | --- |
> | Initial | 4 | 4 | 2 | 1 |
> | Remove ana | 3 | 3 | 1 | 1 |
> | Reject a | 3 | 3 | 1 | 1 |

At each node the pass count equals its ending count plus the sum of child pass counts. Check the exact ending first, then decrement the saved path including the root. Updating on the way down would corrupt ancestors after a failed removal.

```pseudo
path = follow word including root
if absent or last.end equals 0 return false
last.end -= 1
for node in path reduce node.pass by 1
remove edges to zero-count nodes from bottom up
return true
```

## 3 · Cache ranked completions

Weights are car 6, cart 9 and cat 9. Which two appear for ca? What about car?

For ca the tie puts cart before cat. For car the matches are cart then car. A complete word can have a lower rank than its extension.

Walking every descendant and sorting all r matches takes O(r log r) ranking comparisons after enumeration. The empty prefix can expose the entire catalog.

For a static dictionary sort once by descending weight and ascending spelling. Insert in that order and append a reference to each visited list until it holds k entries. Include the root. Continue descending even when an ancestor is full.

| Insert | Root top two | car top two |
| --- | --- | --- |
| cart | cart | cart |
| cat | cart cat | cart |
| car | cart cat | cart car |

For m entries and S characters, construction uses O(m log m) comparisons plus O(S) expected traversal. A lookup costs O(L + k) for references. Storing at most k references per node trades memory for speed.

> [!worked] Rank suggestions
> A catalog caches only its two winners for each prefix. Scores for bean, bear and bell are 9, 7 and 5. A manual correction lowers bean to 2.
>
> | Prefix | Old cache | New cache |
> | --- | --- | --- |
> | b | bean bear | bear bell |
> | be | bean bear | bear bell |
> | bea | bean bear | bear bean |

Reranking two cached entries cannot recover an excluded candidate. For mutable scores repair caches bottom up along the changed path. A child’s third entry cannot reach a parent’s top two because two entries from that same child already outrank it.

```pseudo
repair(p)
    candidates = terminal entry at p if present
    for child of p add child.top to candidates
    p.top = first k by weight descending then word ascending
for p on changed path from leaf to root call repair(p)
```

## 4 · Find the first unique prefix

What distinguishes car, cart and cat?

No prefix isolates car from cart. Only cart singles out cart. The shortest unique prefix of cat is cat.

Compare each word with every other word to find the longest shared beginning. A large common prefix makes each pair expensive.

Insert every distinct word before answering. Walk each word again and stop at the first count of one. If the final node is still shared, record None. Keep the original input order.

| Word | Counts in path order | Result |
| --- | --- | --- |
| car | 3 3 2 | None |
| cart | 3 3 2 1 | cart |
| cat | 3 3 1 | cat |

Both passes together cost expected O(S) time and space. Testing uniqueness during insertion is premature because later words can share the same path.

> [!worked] Find a unique prefix
> For zebra, dog, duck and dove, compute the first prefix that separates each entry. A sorted list offers a useful independent test of a trie implementation.
>
> | Word in sorted order | Shared left | Shared right | Answer |
> | --- | --- | --- | --- |
> | dog | 0 | 2 | dog |
> | dove | 2 | 1 | dov |
> | duck | 1 | 0 | du |
> | zebra | 0 | 0 | z |

All words with a fixed prefix occupy a contiguous interval in sorted order. If another word shares that prefix, at least one immediate neighbor does. Add one to the larger common-prefix length. A result longer than the word is impossible.

```pseudo
sort indexed words by spelling
for each word at position i
    a = shared length with previous or 0
    b = shared length with next or 0
    length = 1 + max(a, b)
    store first length letters or None at original index
```

## 5 · Spend exactly one substitution

With only cart stored, which of cart, cast, car and coat match after exactly one substitution?

Only cast. The exact word spends zero changes, car is too short and coat differs in two positions.

Scan every equal-length word, stopping on a second mismatch. This makes a simple reference implementation for testing the trie.

Search states contain the current node, position and whether a change has been used. Before spending it, try matching and differing children. Afterwards follow only the exact character. Accept at the end only with both a terminal and a spent change.

| Query | Differences | Terminal at equal length | Result |
| --- | --- | --- | --- |
| cart | 0 | yes | false |
| cast | 1 | yes | true |
| car | 0 | no | false |
| coat | 2 | yes | false |

For alphabet size A a direct search can try O(AL) deviations, each followed by up to L exact steps. Worst-case time is O(AL²) with O(L) recursive depth. Shared missing branches often stop much sooner.

> [!worked] Check a near match
> A dictionary stores bat and cat. A query for bat has an exact path and a valid alternative. A greedy matcher follows b whenever possible and gives the wrong result.
>
> | Branch | After first letter | Suffix | Accept |
> | --- | --- | --- | --- |
> | b | unused | at matches | no |
> | c | spent | at matches | yes |
> | d | missing | — | no |

The exact branch is useful only if a mismatch will occur later. Its failure says nothing about alternatives at earlier positions. Branch once per possible first difference and never allow a second difference.

```pseudo
match(p, i, spent)
    if i equals length return p.terminal AND spent
    for ch, child in p.children
        diff = ch differs from query[i]
        if spent and diff continue
        if match(child, i + 1, spent OR diff) return true
    return false
```

## Design lab · Autocomplete after a deletion

A catalog stores pen at weight 9, pencil at 6, pear at 8 and pet at 5. Cache two results per prefix. The business removes pen, but pencil remains on sale. Which caches must change, and which paths must survive?

```mermaid
flowchart TD
  R["pe|pen, pear"]:::blue --> N["pen|pen, pencil"]:::green
  R --> A["pea|pear"]:::grey
  R --> T["pet|pet"]:::grey
  N --> C["penc|pencil"]:::green
```
Figure: The terminal for pen is also a gateway to pencil. Longer suffixes are abbreviated.

### Preserve the descendant first

Unmark pen and remove its own score. The letters c, i and l below it still lead to a terminal. Recompute each cache on the way back from pen through pe, p and the root. The siblings pea and pet have unchanged memberships and can supply their cached entries directly.

| Prefix | Old count | New count | New winners |
|---|---|---|---|
| penc | 1 | 1 | pencil |
| pen | 2 | 1 | pencil |
| pe | 4 | 3 | pear, pencil |
| Empty | 4 | 3 | pear, pencil |

```mermaid
flowchart TD
  R["pe|pear, pencil"]:::green --> N["pen|pencil only"]:::blue
  R --> A["pea|pear"]:::grey
  R --> T["pet|pet"]:::grey
  N --> C["penc|pencil"]:::green
```
Figure: The count at pen is one, yet an exact search for pen must fail.

### Rebuild one node without reading the whole catalog

Collect at most k ranked entries from each child and the entry ending at the node itself, if any. Remove entries that no longer exist before comparing scores. With alphabet size A there are at most Ak + 1 candidates. Sorting those candidates is practical for small fixed k and sparse branching.

```pseudo
refresh(p)
    pass = number of endings at p
    candidates = any active word ending at p
    for child in p.children
        pass += child.pass
        append child.top to candidates
    p.pass = pass
    p.top = first k after ranking candidates
```

> [!mistakes] Recheck uniqueness after a removal
> The word pencil used to need penc to stand apart from pen. It now needs only pen because pear and pet diverge at the third character. The same string can be a unique prefix and fail an exact lookup.

### Check against a plain list

After each write, filter a small reference catalog by the current prefix. Compare the list length to the pass count and its sorted first two entries to the cache. Include the empty prefix, the removed word and a missing extension. The reference scan is slower but its independent implementation makes it a useful test.

## Implementation lab

Build a search box for a small shop. Load car, cart and cat with popularity scores. At every keystroke print exact membership, the number of completions and the top two suggestions. Replay a backspace by keeping a stack of visited nodes. Test ca, car, cart, cap and the empty query.

### Checks to run by hand

| Task | Watch for | Rule |
|---|---|---|
| Test membership | Accepting an unfinished prefix | A terminal flag records a complete word. |
| Count matching contacts | Forgetting duplicate records | Count each addition at the root and along its path. |
| Rank suggestions | Stopping descent at a full list | Cache the best k references at each prefix. |
| Find a unique prefix | Assuming every word has one | Finish all insertions before checking uniqueness. |
| Check a near match | Accepting zero changes | Accept only a terminal reached with one changed letter. |

## Practice with explanations

**1. What does the trie root represent?**

The empty prefix. No edge has been consumed yet.

**2. Where is the empty word marked?**

Root. The empty word consumes no characters.

**3. After adding tea twice and teal once, how many contacts match tea?**

3. Each addition counts and teal extends tea.

**4. Which relation holds at a node with duplicates?**

Pass equals endings plus child passes. Each entry stops here or takes exactly one next edge.

**5. A top-k list is full. Should insertion continue into deeper nodes?**

Yes. A longer prefix may still need this candidate.

**6. For dog and dove, which prefix first identifies dove?**

dov. Both share do and only dove continues through v.

**7. When should you compute final unique prefixes?**

After all insertions. A later word can extend an earlier path.

**8. Only bat and cat are stored. Does bat have a one-change match?**

Yes, cat. The exact branch does not rule out a different word.

## Key terms

- **Terminal flag** — A mark saying a complete word ends here.
- **Pass count** — The number of inserted records sharing a prefix.
- **Top k** — The first k entries under a specified ranking.
- **Unique prefix** — A nonempty prefix shared by exactly one distinct input word.
- **Mismatch budget** — The number of character changes still allowed.

## Interview questions

### Why keep metadata separate from character edges? {basic}

A special dictionary key is safe only when the alphabet excludes it. A node with explicit children and a terminal field still works if punctuation becomes legal.

### When should duplicates be ignored? {tricky}

Use distinct counts for a dictionary of unique spellings. Confirm whether the terminal was already present before incrementing counts, or deduplicate the input before building.

### Why does global sorting work for every prefix? {scenario}

Filtering a sorted list preserves relative order. The sequence reaching each node is precisely that filtered list. Appending the first k therefore handles both ties and prefixes with fewer than k matches.

### Can a terminal marker serve as the distinguishing character? {tricky}

Only when the output alphabet includes a special end symbol. Here answers must be ordinary prefixes of the input, so a shorter word contained in a longer one can have no answer.

### How can a static dictionary avoid branching at query time? {scenario}

For each position index the word with that character replaced by a wildcard. Store the set of original letters for each pattern. A query succeeds if a pattern holds a different letter. Materializing every pattern can take quadratic character storage per word.

> [!cheat]
> - **Test membership** — A terminal flag records a complete word.
> - **Count matching contacts** — Count each addition at the root and along its path.
> - **Rank suggestions** — Cache the best k references at each prefix.
> - **Find a unique prefix** — Finish all insertions before checking uniqueness.
> - **Check a near match** — Accept only a terminal reached with one changed letter.
