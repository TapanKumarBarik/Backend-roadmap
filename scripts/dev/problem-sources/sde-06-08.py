# Day 70. Build with scripts/dev/code-problem-builder.py.
PROBLEMS = [
    P(
        slug='maximum-xor',
        title='Maximum XOR',
        topic='linked-lists-and-trees',
        module='sde-program/06-advanced-dsa-3/08-tries-2/README.md',
        difficulty='intermediate',
        description='Choose two distinct positions whose bitwise XOR is largest.',
        statement=r'''Write `maximum_xor(nums)`. Return the maximum pair XOR. The list contains 2 to 20,000 integers between 0 and 65,535 inclusive. Equal values at different positions are allowed.

**Examples**

```python
maximum_xor([3,10,5,25,2,8]) # 28
maximum_xor([7,7])           # 0
```''',
        starter=r'''def maximum_xor(nums):
    ...''',
        tests=r'''assert maximum_xor([3,10,5,25,2,8])==28
assert maximum_xor([7,7])==0
assert maximum_xor([0,65535])==65535
assert maximum_xor([8,9,10])==3
assert maximum_xor([1,2,4,8])==12
assert maximum_xor([32768,1,5])==32773
assert maximum_xor(list(range(16384)))==16383''',
        solution=r'''def maximum_xor(nums):
    root = {}
    def put(x, idx):
        p = root
        for shift in range(15, -1, -1):
            b = (x >> shift) & 1
            p = p.setdefault(b, {})
        p['index'] = idx
    def query(x):
        p, score = root, 0
        for shift in range(15, -1, -1):
            b = (x >> shift) & 1
            if 1-b in p:
                p = p[1-b]
                score |= 1 << shift
            else:
                p = p[b]
        return score, p['index']
    put(nums[0], 0)
    best = 0
    for i in range(1, len(nums)):
        best = max(best, query(nums[i])[0])
        put(nums[i], i)
    return best''',
        hints=['Write values using 16 bits, including leading zeros.', 'At the highest undecided bit, prefer the opposite branch.', 'Query the earlier values before inserting the new one.'],
        explanation='At bit b, a one contributes 2^b, more than the sum of every lower bit. Choose it whenever possible, then continue in that subtree. Query before insertion to guarantee different positions. For width W the trie takes O(nW) time and at most O(nW) nodes.',
    ),
    P(
        slug='maximum-xor-subarray',
        title='Maximum XOR Subarray',
        topic='linked-lists-and-trees',
        module='sde-program/06-advanced-dsa-3/08-tries-2/README.md',
        difficulty='intermediate',
        description='Return the inclusive endpoints of the strongest nonempty XOR segment.',
        statement=r'''Write `best_segment(nums)`. Return a tuple (start, end) of zero-based inclusive indices maximizing the XOR of a nonempty contiguous subarray. Break ties by shortest length, then earliest start. The list contains 1 to 20,000 integers in [0, 65535].

**Examples**

```python
best_segment([1,2,3]) # (2, 2)
best_segment([4,1,2]) # (0, 2)
```''',
        starter=r'''def best_segment(nums):
    ...''',
        tests=r'''assert best_segment([1,2,3])==(2,2)
assert best_segment([4,1,2])==(0,2)
assert best_segment([0])==(0,0)
assert best_segment([0,0,0])==(0,0)
assert best_segment([0,7,7])==(1,1)
assert best_segment([1,2,1])==(0,1)
assert best_segment([32768,32767])==(0,1)
assert best_segment([4,6,1,2])==(1,2)
assert best_segment([0]*10000+[65535])==(10000,10000)''',
        solution=r'''def best_segment(nums):
    root = {}
    def put(x, idx):
        p = root
        for shift in range(15, -1, -1):
            b = (x >> shift) & 1
            p = p.setdefault(b, {})
        p['index'] = idx
    def query(x):
        p, score = root, 0
        for shift in range(15, -1, -1):
            b = (x >> shift) & 1
            if 1-b in p:
                p = p[1-b]
                score |= 1 << shift
            else:
                p = p[b]
        return score, p['index']
    put(0, 0)
    prefix = 0
    best = None
    for end, value in enumerate(nums):
        prefix ^= value
        score, start = query(prefix)
        rank = (score, -(end-start+1), -start)
        if best is None or rank > best:
            best, answer = rank, (start, end)
        put(prefix, end+1)
    return answer''',
        hints=['XOR of two prefix values cancels their shared part.', 'Store prefix zero before reading an element.', 'For a repeated prefix keep its latest position to minimize length.'],
        explanation='The prefix after end XOR the prefix before start equals the segment XOR. The trie stores only earlier prefixes, ensuring a nonempty segment. Later copies of a prefix give shorter spans at the same end. Compare scores, then negative lengths, then negative starts. O(nW) time and space.',
    ),
    P(
        slug='map-sum-pairs',
        title='Map Sum Pairs!',
        topic='linked-lists-and-trees',
        module='sde-program/06-advanced-dsa-3/08-tries-2/README.md',
        difficulty='intermediate',
        description='Overwrite word values and query the sum under a prefix.',
        statement=r'''Write `map_sums(operations)`. Process ("put", key, value) and ("sum", prefix) tuples in order. Each put replaces any previous signed integer for that key. Return one result per sum. Missing prefixes contribute zero. Keys are nonempty and the empty prefix includes all keys. Words and queries contain only lowercase English letters. A word may be up to 60 letters long. Total input length is at most 50,000 characters.

**Examples**

```python
ops = [('put','app',4), ('sum','ap')]
map_sums(ops) # [4]
map_sums([('sum','')]) # [0]
```''',
        starter=r'''def map_sums(operations):
    ...''',
        tests=r'''assert map_sums([('put','app',4),('sum','ap')])==[4]
assert map_sums([('sum','')])==[0]
assert map_sums([])==[]
assert map_sums([('put','a',8),('put','a',2),('sum','a')])==[2]
assert map_sums([('put','a',3),('put','ab',-4),('sum','a'),('sum','ab'),('sum','')])==[-1,-4,-1]
assert map_sums([('put','a',1),('put','b',2),('sum','c'),('sum','')])==[0,3]
assert map_sums([('put','car',4),('sum','c'),('put','car',0),('sum','c')])==[4,0]''',
        solution=r'''def map_sums(operations):
    root, old, result = {}, {}, []
    for op, key, *args in operations:
        p = root
        if op == 'put':
            delta = args[0] - old.get(key, 0)
            old[key] = args[0]
            for ch in '^' + key:
                p = p.setdefault(ch, {})
                p['#'] = p.get('#', 0) + delta
        else:
            for ch in '^' + key:
                p = p.get(ch, {})
            result.append(p.get('#', 0))
    return result''',
        hints=['What should happen to an ancestor when 8 becomes 2?', 'Keep the previous exact value separately.', 'Add only the difference to every prefix, including the empty one.'],
        explanation='All ancestors of a changed key gain new value minus old value. Other paths keep their totals. With hash maps, processing q operations and S letters takes expected O(S+q) time and linear storage.',
    ),
    P(
        slug='valid-phone-directory',
        title='Valid Phone Directory!',
        topic='linked-lists-and-trees',
        module='sde-program/06-advanced-dsa-3/08-tries-2/README.md',
        difficulty='intermediate',
        description='Reject duplicate numbers and prefix conflicts in either insertion order.',
        statement=r'''Write `valid_directory(numbers)`. Return True exactly when no number is a prefix of another entry. Identical entries conflict. Each number is a nonempty string of digits. Keep leading zeros. Empty input is valid. Total length is at most 100,000 digits.

**Examples**

```python
valid_directory(['12','123']) # False
valid_directory(['01','10'])  # True
```''',
        starter=r'''def valid_directory(numbers):
    ...''',
        tests=r'''assert valid_directory(['12','123']) is False
assert valid_directory(['01','10']) is True
assert valid_directory(['123','12']) is False
assert valid_directory([]) is True
assert valid_directory(['0']) is True
assert valid_directory(['001','1','01']) is True
assert valid_directory(['91','91']) is False
assert valid_directory(['911','97625999','91125426']) is False
assert valid_directory(['123','124','129']) is True''',
        solution=r'''def valid_directory(numbers):
    root = {}
    for number in numbers:
        p = root
        for digit in number:
            if '#' in p:
                return False
            p = p.setdefault(digit, {})
        if p:
            return False
        p['#'] = True
    return True''',
        hints=['Use digits as characters to preserve zeros.', 'An end marker before the final digit means an earlier number is shorter.', 'At the end an existing marker or any child is a conflict.'],
        explanation='Reject a previously completed prefix on the way down. A nonempty final node holds either a prior terminal or a continuation, detecting equality and the reverse insertion order. O(S) expected time and O(S) space for S digits.',
    ),
]
