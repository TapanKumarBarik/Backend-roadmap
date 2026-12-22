# Day 68. Build with scripts/dev/code-problem-builder.py.
PROBLEMS = [
    P(
        slug='spelling-checker',
        title='Spelling Checker',
        topic='linked-lists-and-trees',
        module='sde-program/06-advanced-dsa-3/07-tries-1/README.md',
        difficulty='intermediate',
        description='Distinguish complete words from paths that only spell a prefix.',
        statement=r'''Write `spell(words, queries)`. Return a list of booleans for exact dictionary membership in query order. Ignore duplicate dictionary entries. Empty strings are allowed. Implement the index as a trie. Words and queries contain only lowercase English letters. A word may be up to 60 letters long. Total input length is at most 50,000 characters.

**Examples**

```python
spell(['car'], ['ca', 'car']) # [False, True]
spell([], ['a']) # [False]
```''',
        starter=r'''def spell(words, queries):
    ...''',
        tests=r'''assert spell(['car'],['ca','car'])==[False,True]
assert spell([],['a'])==[False]
assert spell(['a','a','ab'],['ab','a','aa'])==[True,True,False]
assert spell([''],['','a'])==[True,False]
assert spell(['bat'],[])==[]
assert spell(['bat'],['','bats','bat','bat'])==[False,False,True,True]
assert spell(['abc','abcd'],['bc','c','ab'])==[False]*3''',
        solution=r'''def spell(words, queries):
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
    return out''',
        hints=['Which node represents the empty string?', 'Reserve a marker outside the alphabet.', 'Check the marker only after matching the entire query.'],
        explanation='Each character moves down one edge. A terminal marker distinguishes a word from a prefix and survives longer inserts. Expected time is linear in all characters plus the number of strings. Storage is proportional to distinct prefixes and the output.',
    ),
    P(
        slug='auto-complete',
        title='Auto Complete',
        topic='linked-lists-and-trees',
        module='sde-program/06-advanced-dsa-3/07-tries-1/README.md',
        difficulty='advanced',
        description='Rank matching words by popularity with a predictable tie rule.',
        statement=r'''Write `suggest(entries, prefixes, k)`. Each entry is a (distinct nonempty word, positive integer weight) pair. Return a list of suggestions for each prefix, including the empty prefix. Each result holds up to k matching words ordered by decreasing weight, then alphabetically. Use [] for no matches. 1 ≤ k ≤ 10. Words and queries contain only lowercase English letters. A word may be up to 60 letters long. Total input length is at most 50,000 characters.

**Examples**

```python
a = [('cat', 2), ('car', 2), ('cap', 1)]
suggest(a, ['ca'], 2) # [['car', 'cat']]
suggest(a, ['z'], 1)  # [[]]
```''',
        starter=r'''def suggest(entries, prefixes, k):
    ...''',
        tests=r'''a=[('cat',2),('car',2),('cap',1)]
assert suggest(a,['ca'],2)==[['car','cat']]
assert suggest(a,['z'],1)==[[]]
assert suggest([],['x',''],2)==[[],[]]
assert suggest(a,['','cap','ca'],1)==[['car'],['cap'],['car']]
assert suggest([('a',1),('ab',8)],['a','ab','abc'],3)==[['ab','a'],['ab'],[]]
assert suggest([('go',10),('gone',2)],['g','g'],1)==[['go'],['go']]
assert suggest(a,[],2)==[]
assert suggest([('ab',5),('az',10),('a',8)],['a'],2)==[['az','a']]''',
        solution=r'''def suggest(entries, prefixes, k):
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
    return answers''',
        hints=['Rank entries once before inserting.', 'Keep at most k suggestions on each visited prefix.', 'Include a shared starting node for the empty prefix.'],
        explanation='Sorted insertion delivers words in final ranking order, so each prefix can keep its first k matches. With n words and S input characters, building takes O(n log n) comparisons plus O(S+n) expected dictionary work. Queries cost their length plus output size. The cache uses up to k references per prefix.',
    ),
    P(
        slug='shortest-unique-prefix',
        title='Shortest Unique Prefix',
        topic='linked-lists-and-trees',
        module='sde-program/06-advanced-dsa-3/07-tries-1/README.md',
        difficulty='intermediate',
        description='Find the first distinguishing prefix for each dictionary word.',
        statement=r'''Write `unique_prefixes(words)`. Words are distinct and nonempty. Return one result per word in input order. Choose the shortest nonempty prefix belonging to exactly one input word. Use None if even the complete word prefixes another word. Words and queries contain only lowercase English letters. A word may be up to 60 letters long. Total input length is at most 50,000 characters.

**Examples**

```python
unique_prefixes(['car','cat']) # ['car','cat']
unique_prefixes(['a','ab'])    # [None,'ab']
```''',
        starter=r'''def unique_prefixes(words):
    ...''',
        tests=r'''assert unique_prefixes(['car','cat'])==['car','cat']
assert unique_prefixes(['a','ab'])==[None,'ab']
assert unique_prefixes([])==[]
assert unique_prefixes(['hello'])==['h']
assert unique_prefixes(['dog','dove','duck','zebra'])==['dog','dov','du','z']
assert unique_prefixes(['ape','a','ap'])==['ape',None,None]
assert unique_prefixes(['z','cat','cap','b'])==['z','cat','cap','b']''',
        solution=r'''def unique_prefixes(words):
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
    return out''',
        hints=['Count how many words pass through each node.', 'Walk each word again after all inserts.', 'Stop at the first count of one. Reaching the word end may still leave a tie.'],
        explanation='Prefix counts never increase as you descend. Every earlier prefix still matches multiple words, which proves minimality. Two passes take expected O(S) time and O(S) space for S letters.',
    ),
    P(
        slug='contact-finder',
        title='Contact Finder',
        topic='linked-lists-and-trees',
        module='sde-program/06-advanced-dsa-3/07-tries-1/README.md',
        difficulty='intermediate',
        description='Maintain prefix counts as contacts arrive.',
        statement=r'''Write `contacts(operations)`. Each operation is an ("add", name) or ("find", prefix) pair. Names are nonempty. Each add counts, including duplicates. Return the count at each find in chronological order. An empty prefix matches all entries so far. Words and queries contain only lowercase English letters. A word may be up to 60 letters long. Total input length is at most 50,000 characters.

**Examples**

```python
ops = [('add','amy'), ('find','am')]
contacts(ops) # [1]
contacts([('find','')]) # [0]
```''',
        starter=r'''def contacts(operations):
    ...''',
        tests=r'''assert contacts([('add','amy'),('find','am')])==[1]
assert contacts([('find','')])==[0]
assert contacts([])==[]
assert contacts([('add','x')])==[]
assert contacts([('find','a'),('add','a'),('find','a'),('add','a'),('find','')])==[0,1,2]
assert contacts([('add','an'),('add','ant'),('find','an'),('find','ant'),('find','ants')])==[2,1,0]
assert contacts([('add','aa')]*1000+[('find','a')])==[1000]''',
        solution=r'''def contacts(operations):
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
    return out''',
        hints=['Process in order. Later adds cannot affect earlier queries.', 'Increment each prefix once per addition.', 'Include an entry for the empty prefix.'],
        explanation='The count on a prefix equals the number of additions that visited it. Missing paths have count zero. A shared starting character accounts for empty queries. Expected O(S + q) time for S letters and q operations, with linear space.',
    ),
    P(
        slug='modified-search',
        title='Modified Search',
        topic='linked-lists-and-trees',
        module='sde-program/06-advanced-dsa-3/07-tries-1/README.md',
        difficulty='intermediate',
        description='Match a dictionary word after exactly one character substitution.',
        statement=r'''Write `one_change(words, queries)`. Return a boolean per query. A match must have equal length and differ at exactly one position. An exact match alone fails. Insertions and deletions are forbidden. Empty strings are allowed. Words and queries contain only lowercase English letters. A word may be up to 60 letters long. Total input length is at most 50,000 characters.

**Examples**

```python
one_change(['cat'], ['bat','cat']) # [True, False]
one_change(['car','cat'], ['cat']) # [True]
```''',
        starter=r'''def one_change(words, queries):
    ...''',
        tests=r'''assert one_change(['cat'],['bat','cat'])==[True,False]
assert one_change(['car','cat'],['cat'])==[True]
assert one_change([],['a'])==[False]
assert one_change(['cars'],['bar'])==[False]
assert one_change([''],['','a'])==[False,False]
assert one_change(['a','abc'],['b','ab','acc','zzz'])==[True,False,True,False]
assert one_change(['ab','ab'],['ab','ba'])==[False,False]
assert one_change(['tree'],['free','tre','trees','true'])==[True,False,False,True]''',
        solution=r'''def one_change(words, queries):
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
    return [match(root, 0, False, q) for q in queries]''',
        hints=['Carry a flag for the remaining edit.', 'After spending it, follow only the requested letter.', 'Require both a complete word and one used substitution at the end.'],
        explanation='Each candidate path either matches exactly so far or spent its single edit at an earlier position. For alphabet size A and length L, at most A alternatives per position each scan at most L characters. Worst case O(A L²) per query with O(L) recursion beyond the trie.',
    ),
]
