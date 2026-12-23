# Day 81. Build with scripts/dev/code-problem-builder.py.
PROBLEMS = [
    P(
        slug='longest-palindromic-subsequence',
        title='Longest Palindromic Subsequence',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/06-dynamic-programming-6/README.md',
        difficulty='intermediate',
        description='Find the length of the longest palindromic subsequence.',
        statement=r'''Write `mirror_length(text)`. Return the length of the longest subsequence that reads the same in both directions. Deletions may create gaps. Up to 700 lowercase letters. Empty input has length zero.

**Examples**

```python
mirror_length('bbbab')  # 4
mirror_length('cbbd')  # 2
```''',
        starter=r'''def mirror_length(text):
    ...''',
        tests=r'''assert mirror_length('bbbab') == 4
assert mirror_length('cbbd') == 2
assert mirror_length('') == 0
assert mirror_length('a') == 1
assert mirror_length('aa') == 2
assert mirror_length('abcd') == 1
assert mirror_length('agbdba') == 5
assert mirror_length('character') == 5''',
        solution=r'''def mirror_length(text):
    n = len(text)
    dp = [[0]*n for _ in range(n)]
    for i in range(n-1, -1, -1):
        dp[i][i] = 1
        for j in range(i+1,n):
            if text[i] == text[j]:
                dp[i][j] = 2 + dp[i+1][j-1]
            else:
                dp[i][j] = max(dp[i+1][j], dp[i][j-1])
    return dp[0][-1] if n else 0''',
        hints=['Look at the two ends of an interval.', 'Equal ends can wrap the best interior.', 'Otherwise drop one endpoint at a time.'],
        explanation='If endpoints differ no palindrome uses both. When equal, any solution using at most one endpoint can be matched or improved by wrapping an optimal interior with both. Fill shorter intervals first. O(n²) time and space.',
    ),
    P(
        slug='matrix-chain-multiplication',
        title='Matrix Chain Multiplication',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/06-dynamic-programming-6/README.md',
        difficulty='intermediate',
        description='Find the minimum number of scalar multiplications needed to multiply a chain of matrices.',
        statement=r'''Write `chain_cost(dims)`. Matrix i has dimensions dims[i] by dims[i+1]. Keep the order and choose parentheses minimizing scalar multiplications. Multiplying a by b and b by c costs a*b*c. Return the minimum. There are 2 to 101 dimensions, positive integers at most 1000.

**Examples**

```python
chain_cost([10,30,5,60])  # 4500
chain_cost([5,7])  # 0
```''',
        starter=r'''def chain_cost(dims):
    ...''',
        tests=r'''assert chain_cost([10,30,5,60]) == 4500
assert chain_cost([5,7]) == 0
assert chain_cost([2,3,4]) == 24
assert chain_cost([40,20,30,10,30]) == 26000
assert chain_cost([10,5,30,2]) == 400
assert chain_cost([2,2,2,2]) == 16
assert chain_cost([3,4,5,2,6]) == 100''',
        solution=r'''def chain_cost(dims):
    n = len(dims)
    dp = [[0]*n for _ in range(n)]
    for width in range(2,n):
        for i in range(n-width):
            j = i+width
            dp[i][j] = min(dp[i][k]+dp[k][j]+dims[i]*dims[k]*dims[j]
                           for k in range(i+1,j))
    return dp[0][-1]''',
        hints=['Which multiplication happens last?', 'Split a dimension interval at every internal index.', 'Add the two optimal subcosts and the final product cost.'],
        explanation='Interval [i,j] in the dimension list describes matrices i through j−1. Any split k produces outer dimensions dims[i] and dims[j]. Only the inner dimension depends on k. O(n³) time and O(n²) space.',
    ),
    P(
        slug='russian-doll-envelopes',
        title='Russian Doll Envelopes',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/06-dynamic-programming-6/README.md',
        difficulty='intermediate',
        description='Find the maximum number of envelopes that can be nested inside each other.',
        statement=r'''Write `nest(envelopes)`. Return the maximum number of envelopes in a nesting chain. Each envelope is [width,height] with integer dimensions from 1 to 10^9. Both dimensions must strictly increase. Rotation is forbidden. Up to 100000 envelopes.

**Examples**

```python
nest([[5,4],[6,4],[6,7],[2,3]])  # 3
nest([[2,2],[2,3]])  # 1
```''',
        starter=r'''def nest(envelopes):
    ...''',
        tests=r'''assert nest([[5,4],[6,4],[6,7],[2,3]]) == 3
assert nest([[2,2],[2,3]]) == 1
assert nest([]) == 0
assert nest([[1,1]]) == 1
assert nest([[2,2],[3,2]]) == 1
assert nest([[3,3],[1,5],[4,4]]) == 2
assert nest([[1,2],[1,2],[2,3]]) == 2''',
        solution=r'''def nest(envelopes):
    from bisect import bisect_left
    tails = []
    for w,h in sorted(envelopes, key=lambda e: (e[0], -e[1])):
        i = bisect_left(tails, h)
        if i == len(tails):
            tails.append(h)
        else:
            tails[i] = h
    return len(tails)''',
        hints=['Sort by width and examine heights.', 'Equal widths must not create an increasing run.', 'Find the first tail at least as large as the height.'],
        explanation='Sort equal widths by descending height to prevent a strictly increasing height sequence from taking two of them. Maintain the least possible tail for each chain length. O(n log n) time and O(n) space.',
    ),
    P(
        slug='interleaving-strings',
        title='Interleaving Strings',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/06-dynamic-programming-6/README.md',
        difficulty='intermediate',
        description='Check whether C is formed by interleaving A and B.',
        statement=r'''Write `weaves(a, b, target)`. Return True if target uses every character of a and b exactly once while preserving the order inside each source. The two sources contain up to 400 lowercase letters each. The target length is at most 800.

**Examples**

```python
weaves('ab','cd','acbd')  # True
weaves('ab','cd','adbc')  # False
```''',
        starter=r'''def weaves(a, b, target):
    ...''',
        tests=r'''assert weaves('ab','cd','acbd') == True
assert weaves('ab','cd','adbc') == False
assert weaves('','','') == True
assert weaves('a','','a') == True
assert weaves('','ab','ba') == False
assert weaves('a','b','abx') == False
assert weaves('aa','ab','abaa') == True
assert weaves('aabcc','dbbca','aadbbbaccc') == False''',
        solution=r'''def weaves(a, b, target):
    if len(a)+len(b) != len(target):
        return False
    dp = [True] + [False]*len(b)
    for i in range(len(a)+1):
        for j in range(len(b)+1):
            if i+j == 0:
                continue
            ch = target[i+j-1]
            above = i > 0 and dp[j] and a[i-1] == ch
            left = j > 0 and dp[j-1] and b[j-1] == ch
            dp[j] = left or above
    return dp[-1]''',
        hints=['Check total length first.', 'After i and j letters the target index is fixed.', 'Either source may supply the last matching letter.'],
        explanation='The next target prefix has length i+j. A reachable predecessor above can supply the last character from a and one to the left can supply it from b. Preserve both alternatives on ties. O((m+1)(n+1)) time and O(n+1) space.',
    ),
    P(
        slug='palindrome-partitioning-ii',
        title='Palindrome Partitioning II',
        topic='dynamic-programming',
        module='sde-program/07-advanced-dsa-4/06-dynamic-programming-6/README.md',
        difficulty='intermediate',
        description='Find the minimum cuts needed to split a string into palindromes.',
        statement=r'''Write `min_cuts(text)`. Cut a string of up to 700 lowercase letters into contiguous palindromes. Return the minimum number of cuts. Empty text needs zero cuts.

**Examples**

```python
min_cuts('aab')  # 1
min_cuts('racecar')  # 0
```''',
        starter=r'''def min_cuts(text):
    ...''',
        tests=r'''assert min_cuts('aab') == 1
assert min_cuts('racecar') == 0
assert min_cuts('') == 0
assert min_cuts('z') == 0
assert min_cuts('abc') == 2
assert min_cuts('abbaeae') == 1
assert min_cuts('ababbbabbababa') == 3
assert min_cuts('aa') == 0
assert min_cuts('banana') == 1''',
        solution=r'''def min_cuts(text):
    n = len(text)
    if n == 0:
        return 0
    pal = [[False]*n for _ in range(n)]
    cuts = [-1] + list(range(n))
    for j in range(n):
        for i in range(j+1):
            if text[i] == text[j] and (j-i < 2 or pal[i+1][j-1]):
                pal[i][j] = True
                cuts[j+1] = min(cuts[j+1], cuts[i]+1)
    return cuts[n]''',
        hints=['Which palindrome forms the last block?', 'Precompute valid intervals as right endpoints advance.', 'The first block needs no cut before it.'],
        explanation='If text[i..j] is a palindrome, append it to an optimal partition of the first i characters. A virtual cost of −1 for the empty prefix cancels the cut before the first block. O(n²) time and space.',
    ),
]
