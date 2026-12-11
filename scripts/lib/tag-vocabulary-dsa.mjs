// The words that earn a tag in the SDE Program's lectures (content/sde-program/). The backend vocabulary (tag-vocabulary.mjs) is built for
// service-and-infrastructure lessons and misreads a data-structures lecture: "the rest of the list" is not REST, an array index is not a
// database index, and "tracing a recursive call" is not distributed tracing. So a lecture of the program is scored with this list instead.
// Pure data; the logic that applies it is in tags.mjs. A word is matched whole (no \b, so the file can be written and read as plain text).
const word = (alternatives) => new RegExp(`(?<![a-z])(?:${alternatives})(?![a-z])`, 'gi');

export const DSA_VOCABULARY = {
  'recursion': word('recurs(?:ion|ive|ively)|base case|recursive case|call stack'),
  'sorting': word('sorting|bubble sort|selection sort|insertion sort|merge sort|quick ?sort|counting sort|comparator|stable sort'),
  'hashing': word('hash(?:ing)?(?: table| map| set| function)?|hash tables?|collisions?|load factor|dictionary|dictionaries'),
  'strings': word('palindromes?|substrings?|ascii|unicode|utf-?8|utf-?16|anagrams?|character codes?|code points?'),
  'time-complexity': word('big-?o|time complexity|space complexity|amortis?ed|o[(]n[)]|o[(]log n[)]|o[(]n log n[)]|o[(]n[^)]{0,4}2[)]'),
  'bit-manipulation': word('bitwise|bit ?mask|xor|two.s complement|popcount|bit manipulation'),
  'arrays': word('arrays?|subarrays?|dynamic arrays?|in.place'),
  'prefix-sums': word('prefix sums?|running totals?|carry forward|difference array'),
  'matrices': word('2d matri(?:x|ces)|matrix|matrices|row.major|spiral'),
  'two-pointers': word('two pointers?|sliding window|left and right pointers?'),
  'binary-search': word('binary search|lower bound|upper bound|bisect'),
  'linked-list': word('linked lists?|singly linked|doubly linked|head pointer'),
  'stacks-queues': word('stack data structure|push and pop|lifo|fifo|monotonic (?:stack|queue)|deque'),
  'heaps': word('heaps?|priority queue|heapify'),
  'trees': word('binary trees?|bst|binary search tree|inorder|preorder|postorder|tree traversal'),
  'graphs': word('graphs?|bfs|dfs|breadth.first|depth.first|adjacency'),
  'dynamic-programming': word('dynamic programming|memoi[sz]ation|tabulation|dp table|knapsack|overlapping subproblems'),
  'backtracking': word('backtracking|subsets?|subsequences?|permutations?|combinations?'),
  'maths': word('modular arithmetic|gcd|prime numbers?|sieve|fast power|exponentiation|number of divisors'),
  'greedy': word('greedy')
};
