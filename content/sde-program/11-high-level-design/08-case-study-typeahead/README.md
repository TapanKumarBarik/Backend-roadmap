# Case Study: Typeahead

<!-- hero: hld -->
**Track 11: High-Level Design · Lecture 136 of 182 · Day 155** · Prerequisites: [NoSQL Internals](../07-nosql-internals/README.md).

> **Shared workbook** [Storage, messaging and search · PDF](/notes/sde-program/11-high-level-design/07-nosql-internals.pdf) · See case 08, “The word that overtook yesterday’s winner”.

> [!sixty]
> 1. **Trie.** Follow one edge per prefix character.
> 2. **Top K.** Precompute a short ranked list at selected prefix nodes.
> 3. **Decay.** Discount older observations to let recent demand matter.
> 4. **Watch for this.** Sampling one fixed percent of words instead of events can permanently exclude a phrase. Scaling counts cannot recover an unobserved word.
> 5. **Try it.** Rank three hourly search buckets. The prefix is ca. Earlier hours contribute half as much per hour of age.

## Roadmap

Yesterday’s most popular completion for ca was car. A new event makes cat trend. A phone sends a request on every keystroke. Scanning every known phrase for every prefix would spend most of the search budget before the user presses Enter.

After this lecture you will be able to do four things.

- Build a prefix ranking.
- Calculate decay.
- Estimate sampled counts.
- Reject delayed replies.

> [!key] Build typeahead suggestions from ranked prefix lists. Use event sampling to reduce ingestion cost and time decay to reflect changing demand.

## Full lessons and diagrams

- [Typeahead / Autocomplete: Full System Design Mock Interview, 9 Steps](../../../system-design/22-interview-design-problems/22-typeahead-autocomplete/README.md)
- [Autocomplete at Scale: Tries, Edge N-Grams & Caching](../../../system-design/16-search/08-autocomplete-at-scale/README.md)
- [Top-K & Heavy Hitters: Designing Trending Hashtags](../../../system-design/17-realtime-and-data/15-top-k-heavy-hitters/README.md)

## The word that overtook yesterday’s winner

At hour 2 give each observation half its previous weight per elapsed hour. Eight searches for car at hour 0 count as two. Four for cab at hour 1 also count as two. Three for cat now count as three. Break ties alphabetically so replicas display the same order.

![At hour 2 cat leads. The tie between cab and car breaks alphabetically.](images/case.svg)

*At hour 2 cat leads. The tie between cab and car breaks alphabetically.*

### By hand

| Term | Observed | Score now |
| --- | --- | --- |
| car | 8 at hour 0 | 2 |
| cab | 4 at hour 1 | 2 |
| cat | 3 at hour 2 | 3 |
| tea | 7 at hour 2 | Wrong prefix |

Which two suggestions should ca return? What if the user has already typed car?

<details><summary>Check your reasoning</summary>

For ca return cat then cab. At car only car matches. Reusing a truncated parent list for every deeper prefix loses valid results.

</details>

### How it works

Aggregate events off the read path. Publish a versioned trie and cache common prefixes. Prefix lookup plus a stored list costs O(prefix length + K), excluding returned text. To cut write volume, independently retain one in 100 events and weight each by 100. A rare word can vanish from a sample. Keep a less aggressive policy for sparse prefixes.

### Run the example

Rank three hourly search buckets. The prefix is ca. Earlier hours contribute half as much per hour of age.

````carousel

```python
scores = {}
for hour, term, count in [(0, "car", 8), (2, "cat", 3), (1, "cab", 4), (2, "tea", 7)]:
    if term.startswith("ca"):
        scores[term] = scores.get(term, 0) + count * 2 ** hour
for term in sorted(scores, key=lambda s: (-scores[s], s)):
    print(term, format(scores[term] / 4, "g"))
```

```text
cat 3
cab 2
car 2
```

<!-- slide -->

```javascript
const scores = new Map();
for (const [hour, term, count] of [[0, "car", 8], [2, "cat", 3], [1, "cab", 4], [2, "tea", 7]]) {
  if (term.startsWith("ca")) {
    scores.set(term, (scores.get(term) ?? 0) + count * 2 ** hour);
  }
}
const terms = [...scores.keys()].sort((a, b) =>
  scores.get(b) - scores.get(a) || (a < b ? -1 : a > b ? 1 : 0));
for (const term of terms) console.log(term, scores.get(term) / 4);
```

```text
cat 3
cab 2
car 2
```

````

> [!pitfall] Sampling one fixed percent of words instead of events can permanently exclude a phrase. Scaling counts cannot recover an unobserved word.

## Practice

Why does the code multiply by two raised to the event hour?

<details><summary>Reveal the answer</summary>

At hour 2 every decayed score has the same denominator of four. Multiplying all scores by four keeps the ranking and avoids rounding early. The displayed example divides by four again.

</details>

## Project

Build the weighted trie, add decay, then use the sampling exercise. Measure how often your top two suggestions differ from the full-count result on a stream with one rare phrase.

## Interview questions

> [!interview] How would you stop slow network replies from replacing newer suggestions?
> Give each request a sequence number or compare its prefix with the current input. Render only the latest matching response. Cancel prior requests where useful.

## Quiz

- [Typeahead / Autocomplete System Design](/practice/quiz/sdp-typeahead-autocomplete/)
- [Autocomplete at Scale: Tries, Edge N-Grams & Caching](/practice/quiz/srch-autocomplete-at-scale/)

## Glossary and cheat sheet

- **Trie** — Follow one edge per prefix character.
- **Top K** — Precompute a short ranked list at selected prefix nodes.
- **Decay** — Discount older observations to let recent demand matter.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Typeahead prefix index | Advanced | [Solve it now](/practice/code/typeahead-prefix-index/) |
| Typeahead with time decay | Advanced | [Solve it now](/practice/code/typeahead-decay/) |
| One percent search sampling | Beginner | [Solve it now](/practice/code/typeahead-one-percent/) |

## Go deeper on the site

- [Track 11 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Typeahead / Autocomplete: Full System Design Mock Interview, 9 Steps](../../../system-design/22-interview-design-problems/22-typeahead-autocomplete/README.md).

## Next

Previous: [NoSQL Internals](../07-nosql-internals/README.md) · Next: [Multi-Master Replication](../09-multi-master-replication/README.md) · Track overview: [Track: High-Level Design](../README.md)
