# Day 78. Build with scripts/dev/code-problem-builder.py.
PROBLEMS = [
    P(
        slug='regular-expression-match',
        title='Regular Expression Match',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/03-dynamic-programming-3/README.md',
        difficulty='advanced',
        description='Match an entire text with a wildcard pattern containing ? and *.',
        statement=r'''Write `wildcard(text, pattern)`. Use full-string wildcard matching. A question mark matches exactly one character and a star matches any sequence, even empty. All other characters are literal lowercase letters. This exercise uses glob rules. Both strings may be empty and have length at most 500. Return a boolean.

**Examples**

```python
wildcard('cat','c?t')  # True
wildcard('abc','a*')  # True
```''',
        starter=r'''def wildcard(text, pattern):
    ...''',
        tests=r'''assert wildcard('cat','c?t') == True
assert wildcard('abc','a*') == True
assert wildcard('','') == True
assert wildcard('','*') == True
assert wildcard('','?') == False
assert wildcard('a','') == False
assert wildcard('ab','*a') == False
assert wildcard('abcd','**?d') == True
assert wildcard('abcd','a*d?') == False
assert wildcard('abc','b') == False
assert wildcard('ab','a*b') == True''',
        solution=r'''def wildcard(text, pattern):
    dp = [True] + [False]*len(pattern)
    for j,p in enumerate(pattern, 1):
        dp[j] = dp[j-1] and p == '*'
    for ch in text:
        diagonal, dp[0] = dp[0], False
        for j,p in enumerate(pattern, 1):
            above = dp[j]
            if p == '*':
                dp[j] = dp[j-1] or above
            else:
                dp[j] = diagonal and p in ('?', ch)
            diagonal = above
    return dp[-1]''',
        hints=['What can match an empty text?', 'A star can disappear or consume one more character.', 'Save the old diagonal before overwriting it.'],
        explanation='The table matches prefixes. A star uses either the current row to its left or the previous row above. A literal or question mark consumes one character and moves diagonally. O(mn) time and O(pattern length) space.',
    ),
    P(
        slug='count-target-subsequences',
        title='Distinct Subsequences',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/03-dynamic-programming-3/README.md',
        difficulty='intermediate',
        description='Count the distinct subsequences of A that equal B.',
        statement=r'''Write `embedding_count(source, target)`. How many selections of increasing source indices spell target? Equal letters at different positions are separate choices. Return the exact count. Each string contains up to 200 lowercase letters. An empty target has one selection.

**Examples**

```python
embedding_count('babgbag','bag')  # 5
embedding_count('aaa','aa')  # 3
```''',
        starter=r'''def embedding_count(source, target):
    ...''',
        tests=r'''assert embedding_count('babgbag','bag') == 5
assert embedding_count('aaa','aa') == 3
assert embedding_count('','') == 1
assert embedding_count('','x') == 0
assert embedding_count('abc','') == 1
assert embedding_count('ab','aa') == 0
assert embedding_count('banana','ana') == 4
assert embedding_count('rabbit','rabbit') == 1
assert embedding_count('rabbbit','rabbit') == 3''',
        solution=r'''def embedding_count(source, target):
    ways = [1] + [0]*len(target)
    for ch in source:
        for j in range(len(target), 0, -1):
            if ch == target[j-1]:
                ways[j] += ways[j-1]
    return ways[-1]''',
        hints=['Count ways to match each prefix of the target.', 'Either skip the current source character or use it.', 'Sweep target positions right to left.'],
        explanation='Skipping keeps the old count. On equality using the new source position adds the previous count for a target one shorter. Descending order prevents reusing one source letter twice. O(mn) additions and O(n) counts for target length n.',
    ),
    P(
        slug='repeating-subsequence',
        title='Repeating Subsequence',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/03-dynamic-programming-3/README.md',
        difficulty='intermediate',
        description='Check whether the string has a repeating subsequence of length at least 2.',
        statement=r'''Write `has_repeat(text)`. Return True if two equal subsequences of length at least two exist with different source indices at every corresponding position. A position may appear at different offsets in the two subsequences. Up to 500 lowercase letters.

**Examples**

```python
has_repeat('abab')  # True
has_repeat('abc')  # False
```''',
        starter=r'''def has_repeat(text):
    ...''',
        tests=r'''assert has_repeat('abab') == True
assert has_repeat('abc') == False
assert has_repeat('') == False
assert has_repeat('aa') == False
assert has_repeat('aaa') == True
assert has_repeat('abba') == False
assert has_repeat('aaaa') == True
assert has_repeat('aabebcdd') == True
assert has_repeat('abcda') == False''',
        solution=r'''def has_repeat(text):
    prev = [0]*(len(text)+1)
    for i,x in enumerate(text):
        row = [0]
        for j,y in enumerate(text):
            if i != j and x == y:
                row.append(prev[j]+1)
            else:
                row.append(max(row[-1], prev[j+1]))
        prev = row
    return prev[-1] >= 2''',
        hints=['Compare the string to itself.', 'Disallow matching a letter with the same position.', 'Check whether the best length reaches two.'],
        explanation='An LCS table with self-matches forbidden considers all pairs of increasing index sequences. Only equal symbols at unequal indices can extend a diagonal. O(n²) time and O(n) space.',
    ),
]
