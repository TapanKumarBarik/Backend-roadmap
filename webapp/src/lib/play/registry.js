// The interactive pieces a lecture can embed with `<!-- play: name -->` on a line of its own (lib/markdown/lecturePlay.js draws the captioned frame and the text a
// crawler or a reader without scripts sees; lib/play/mount.js fills it in the browser). Data only, so the build's pre-render step can load it in plain Node.
// The sentence each piece shows to a reader without scripts is in blurbs.js, which the browser bundle leaves out.
//
// kind: "Playground" is something to poke (the answer moves as you do); "Step through" is a run of the real algorithm, one step at a time.
export const PLAYS = {
  'cache-budget': { kind: 'Playground', title: 'Keep the database within budget' },
  'scale-out': { kind: 'Playground', title: 'Can your service survive a server failure?' },
  'replica-read': { kind: 'Playground', title: 'Choose a replica after a write' },
  'bit-toggler': {
    kind: 'Playground',
    title: 'Bit toggler'
  },
  'base-converter': {
    kind: 'Step through',
    title: 'Converting by repeated division'
  },
  'xor-cancel': {
    kind: 'Step through',
    title: 'XOR cancels pairs'
  },
  'mod-clock': {
    kind: 'Playground',
    title: 'The remainder on a clock'
  },
  josephus: {
    kind: 'Step through',
    title: 'The circle of people'
  },
  doors: {
    kind: 'Step through',
    title: 'The 100 doors'
  },
  'work-budget': {
    kind: 'Playground',
    title: 'The work against the budget'
  },
  'factor-pairs': {
    kind: 'Step through',
    title: 'Counting factors in pairs'
  },
  'prime-test': {
    kind: 'Step through',
    title: 'Is it prime?'
  },
  'lowest-bit': {
    kind: 'Playground',
    title: 'The lowest 1 bit'
  },
  'bit-counter': {
    kind: 'Step through',
    title: "Kernighan's bit count"
  },
  'subset-masks': {
    kind: 'Step through',
    title: 'Every subset, by counting'
  },
  'term-share': {
    kind: 'Playground',
    title: 'The term that wins'
  },
  halving: {
    kind: 'Step through',
    title: 'Halving down to 1'
  },
  'loop-shapes': {
    kind: 'Playground',
    title: 'Six loops, counted'
  },
  'call-stack': {
    kind: 'Step through',
    title: 'The call stack, frame by frame'
  },
  'pair-set': {
    kind: 'Step through',
    title: 'A set trades memory for time'
  },
  'append-costs': {
    kind: 'Step through',
    title: 'The cost of each append'
  },
  'array-growth': {
    kind: 'Step through',
    title: 'A dynamic array growing'
  },
  'reverse-rotate': {
    kind: 'Step through',
    title: 'Reversing and rotating in place'
  },
  aliases: {
    kind: 'Step through',
    title: 'Names, boxes and copies'
  },
  contribution: {
    kind: 'Playground',
    title: 'How many subarrays hold an item'
  },
  kadane: {
    kind: 'Step through',
    title: "Kadane's algorithm"
  },
  'prefix-range': {
    kind: 'Playground',
    title: 'A range sum from two prefix sums'
  },
  'difference-array': {
    kind: 'Step through',
    title: 'The difference array'
  },
  'carry-forward': {
    kind: 'Step through',
    title: 'Carry forward'
  },
  leaders: {
    kind: 'Step through',
    title: 'Towers that see the sea'
  },
  'sliding-window': {
    kind: 'Step through',
    title: 'Sliding a window'
  },
  'prefix-pairs': {
    kind: 'Step through',
    title: 'Pairing prefixes'
  },
  'spiral-walk': {
    kind: 'Step through',
    title: 'Spiral order'
  },
  'rotate-90': {
    kind: 'Step through',
    title: 'A quarter turn in two moves'
  },
  'line-through': {
    kind: 'Playground',
    title: 'Lines through a grid'
  },
  staircase: {
    kind: 'Step through',
    title: 'Searching a sorted matrix'
  },
  'ring-rotate': {
    kind: 'Step through',
    title: 'Turning a matrix in place'
  },
  'rain-water': {
    kind: 'Step through',
    title: 'Rain water between bars'
  },
  euclid: {
    kind: 'Step through',
    title: "Euclid's algorithm"
  },
  'column-titles': {
    kind: 'Step through',
    title: 'Spreadsheet columns, base 26'
  },
  rectangles: {
    kind: 'Playground',
    title: 'Do two rectangles overlap?'
  },
  'sort-lab': {
    kind: 'Step through',
    title: 'Three simple sorts, counted'
  },
  'comparator-lab': {
    kind: 'Playground',
    title: 'One list, six ways to order it'
  },
  'dutch-flag': {
    kind: 'Step through',
    title: 'Sorting 0s, 1s and 2s in one pass'
  },
  'merge-runs': {
    kind: 'Step through',
    title: 'Merging two sorted runs'
  },
  'merge-count': {
    kind: 'Step through',
    title: 'Counting pairs while merging'
  },
  'partition-pivot': {
    kind: 'Step through',
    title: 'Partitioning around a pivot'
  },
  'binary-halving': {
    kind: 'Step through',
    title: 'Halving a sorted list'
  },
  'single-pairs': {
    kind: 'Step through',
    title: 'The single item of sorted pairs'
  },
  'rotated-halving': {
    kind: 'Step through',
    title: 'The smallest item of a rotated list'
  },
  'answer-halving': {
    kind: 'Step through',
    title: 'Binary search on the answer'
  },
  'split-check': {
    kind: 'Step through',
    title: 'Splitting books among students'
  },
  'pair-target': {
    kind: 'Step through',
    title: 'Two pointers finding a sum'
  },
  'order-tally': {
    kind: 'Step through',
    title: 'Sorting by a given order'
  },
  'line-directions': {
    kind: 'Step through',
    title: 'Points on one line'
  },
  'kmp-match': {
    kind: 'Step through',
    title: 'Searching with the lps array'
  },
  'window-shrink': {
    kind: 'Step through',
    title: 'The shortest window with the needed letters'
  },
  'reverse-range': {
    kind: 'Step through',
    title: 'Reversing part of a linked list'
  },
  'floyd-meet': {
    kind: 'Step through',
    title: 'Finding where a cycle begins'
  },
  'lru-order': {
    kind: 'Step through',
    title: 'A cache that drops the oldest entry'
  },
  'bracket-stack': {
    kind: 'Step through',
    title: 'Checking brackets with a stack'
  },
  'monotone-stack': {
    kind: 'Step through',
    title: 'The next greater value with a stack'
  },
  'trie-words': { kind: 'Step through', title: 'Is this prefix a complete word?' },
  'graph-walk': { kind: 'Step through', title: 'One map, two search orders' },
  'island-scan': { kind: 'Step through', title: 'Does a corner connect two islands?' },
  'topo-ready': { kind: 'Step through', title: 'Which job is free next?' },
  'dijkstra-heap': { kind: 'Step through', title: 'The closest stop is final' },
  'union-find': { kind: 'Step through', title: 'Hang the smaller group under the larger' },
  'rot-spread': { kind: 'Step through', title: 'Rot spreads from every rotten orange at once' },
  'cycle-parent': { kind: 'Step through', title: 'A marked stop that is not the parent' },
  'two-teams': { kind: 'Step through', title: 'Two teams, or a road inside one team' },
  'knight-waves': { kind: 'Step through', title: 'A knight spreads over the board, layer by layer' },
  'zero-one-deque': { kind: 'Step through', title: 'Free moves to the front, walls to the back' },
  'kruskal-forest': { kind: 'Step through', title: 'Build the cheapest bridges, skip the loops' },
  'mst-compare': { kind: 'Step through', title: 'Two ways to the same cheapest network' },
  'floyd-rounds': { kind: 'Step through', title: 'One more stopover town each round' },
  'maze-roll': { kind: 'Step through', title: 'A rolling ball: cells or rolls?' },
  'dp-stairs': { kind: 'Step through', title: 'Count paths up five steps' },
  'dp-grid': { kind: 'Step through', title: 'Route around a wall' },
  'dp-pack': { kind: 'Step through', title: 'Change the knapsack supply' },
  'dp-words': { kind: 'Step through', title: 'Two meanings for a string table' },
  'dp-tails': { kind: 'Step through', title: 'Track the smallest tails' },
  'dp-chain': { kind: 'Step through', title: 'Choose matrix parentheses' },
  'studio-booking': { kind: 'Step through', title: 'Which bookings fit in one studio?' },
  'trie-bits': { kind: 'Step through', title: 'Maximize XOR one bit at a time' },
  'bst-neighbors': { kind: 'Step through', title: 'Find the floor and ceil in a search tree' },
  'traversal-stack': {
    kind: 'Step through',
    title: 'Tree traversals with a stack'
  },
  'level-queue': {
    kind: 'Step through',
    title: 'The levels of a tree with a queue'
  },
  'ring-queue': {
    kind: 'Step through',
    title: 'A queue in a ring of cells'
  },
  'monotone-deque': {
    kind: 'Step through',
    title: 'The maximum of every window with a deque'
  },
  'heap-sift': {
    kind: 'Step through',
    title: 'A heap, one swap at a time'
  },
  'top-b-heap': {
    kind: 'Step through',
    title: 'The smallest values of a stream with a heap'
  },
  'two-heaps': {
    kind: 'Step through',
    title: 'The running median with two heaps'
  },
  'k-way-merge': {
    kind: 'Step through',
    title: 'Merging sorted lists with a heap of their fronts'
  },
  'water-walls': {
    kind: 'Step through',
    title: 'The container with the most water'
  },
  'pair-scan': {
    kind: 'Step through',
    title: 'Counting pairs from both ends'
  },
  'median-lab': {
    kind: 'Playground',
    title: 'The cheapest height to aim at'
  },
  'subset-roles': {
    kind: 'Step through',
    title: 'Largest and smallest of every subset'
  },
  'hash-table': {
    kind: 'Step through',
    title: 'Keys landing in buckets'
  },
  'pair-lookup': {
    kind: 'Step through',
    title: 'Looking for the other half'
  },
  'total-twice': {
    kind: 'Step through',
    title: 'A running total seen twice'
  },
  'prefix-count': {
    kind: 'Step through',
    title: 'Counting runs with a map of totals'
  },
  'run-starts': {
    kind: 'Step through',
    title: 'Counting a run from its first number'
  },
  'window-counts': {
    kind: 'Step through',
    title: 'A count map that slides'
  },
  'char-codes': {
    kind: 'Playground',
    title: 'Characters as numbers'
  },
  'reverse-swaps': {
    kind: 'Step through',
    title: 'Reversing with two pointers'
  },
  'palindrome-centres': {
    kind: 'Step through',
    title: 'Growing a palindrome from each centre'
  },
  'call-trace': {
    kind: 'Step through',
    title: 'The call stack of a recursion'
  },
  'fib-repeats': {
    kind: 'Playground',
    title: 'The same question, asked again and again'
  },
  'power-steps': {
    kind: 'Playground',
    title: 'Halving an exponent'
  },
  'kth-path': {
    kind: 'Step through',
    title: 'Reading a row from its parents'
  },
  'gray-reflect': {
    kind: 'Step through',
    title: 'Building a Gray code by reflecting'
  },
  'hanoi-moves': {
    kind: 'Step through',
    title: 'Moving a tower, disk by disk'
  },
  'tree-levels': {
    kind: 'Playground',
    title: 'Adding up the levels of a recursion tree'
  },
  'subset-choices': {
    kind: 'Step through',
    title: 'Take it or leave it, item by item'
  },
  'subset-walk': {
    kind: 'Step through',
    title: 'Counting order against Gray order'
  },
  'scaling-stages': {
    kind: 'Playground',
    title: 'Evolutionary scaling: Stages 0 to 4'
  },
  'littles-law': {
    kind: 'Playground',
    title: "Little's Law: concurrency vs. latency"
  },
  'availability-nines': {
    kind: 'Playground',
    title: 'Availability nines and composite SLAs'
  },
  'cap-partition': {
    kind: 'Step through',
    title: 'CAP theorem under a network partition'
  },
  'tcp-handshake': {
    kind: 'Step through',
    title: 'TCP three-way handshake (SYN, SYN-ACK, ACK)'
  },
  'cidr-subnet': {
    kind: 'Playground',
    title: 'CIDR prefix and usable host calculator'
  },
  'tls-handshake': {
    kind: 'Step through',
    title: 'TLS 1.3 handshake: 1-RTT vs. 0-RTT'
  },
  'pagination-cursor': {
    kind: 'Playground',
    title: 'Offset vs. cursor pagination under inserts'
  },
  'token-bucket': {
    kind: 'Playground',
    title: 'Token bucket rate limiter'
  },
  'backoff-jitter': {
    kind: 'Playground',
    title: 'Fixed delay vs. exponential backoff + full jitter'
  },
  'kg-traversal': {
    kind: 'Playground',
    title: 'Multi-hop traversal: SQL joins vs. graph adjacency'
  },
  'kg-cypher-match': {
    kind: 'Step through',
    title: 'Cypher MATCH, WHERE, and RETURN execution'
  },
  'kg-owa-cwa': {
    kind: 'Playground',
    title: 'Open-World (OWL) vs. Closed-World (SHACL / SQL)'
  },
  'kg-merge-idempotency': {
    kind: 'Step through',
    title: 'Cypher MERGE idempotency vs. duplicate-node trap'
  },
  'kg-sparql-optional': {
    kind: 'Playground',
    title: 'SPARQL OPTIONAL + FILTER scope trap'
  },
  'kg-shacl-validator': {
    kind: 'Playground',
    title: 'SHACL NodeShape validation tester'
  },
  'kg-graphrag-pipeline': {
    kind: 'Playground',
    title: 'Vector-only RAG vs. Hybrid GraphRAG'
  },
  'sd-consistent-hashing': {
    kind: 'Playground',
    title: 'Modulo hashing vs. consistent hashing ring'
  },
  'sd-circuit-breaker': {
    kind: 'Step through',
    title: 'Circuit breaker state machine'
  },
  'sd-idempotency-store': {
    kind: 'Playground',
    title: 'Idempotency-Key store (201, replay, 409, 422)'
  },
  'sd-deadline-budget': {
    kind: 'Playground',
    title: 'Cross-service deadline propagation'
  },
  'http-cors-preflight': {
    kind: 'Playground',
    title: 'CORS simple request vs. OPTIONS preflight'
  },
  'http-cache-revalidation': {
    kind: 'Step through',
    title: 'HTTP Cache-Control and ETag / 304 revalidation'
  },
  'subsequence-search': {
    kind: 'Step through',
    title: 'Searching for a sum, with and without cuts'
  },
  'distinct-subsequences': {
    kind: 'Step through',
    title: 'Counting the different subsequences of a word'
  },
  'queens-search': {
    kind: 'Step through',
    title: 'Placing queens one row at a time, and backing up'
  },
  'list-pointers': {
    kind: 'Step through',
    title: 'Changing the pointers of a linked list'
  },
  'rain-pointers': {
    kind: 'Step through',
    title: 'Rain water with two pointers'
  },
  'first-missing': {
    kind: 'Step through',
    title: 'Swapping each value to its own place'
  },
  'pick-sides': {
    kind: 'Step through',
    title: 'Picking items from both ends'
  },
  'rect-sums': {
    kind: 'Step through',
    title: 'The sum of a rectangle from four prefix sums'
  },
  'pair-remainders': {
    kind: 'Step through',
    title: 'Pairs whose sum is divisible by m, from remainder counts'
  },
  'gcd-without-one': {
    kind: 'Step through',
    title: 'The gcd left after deleting one item, from prefix and suffix gcds'
  },
  sieve: {
    kind: 'Step through',
    title: 'The sieve of Eratosthenes, crossing out from p times p'
  },
  'spf-factor': {
    kind: 'Step through',
    title: 'Factorizing a number from the smallest prime factor table'
  },
  'pascal-row': {
    kind: 'Step through',
    title: "C(n, r) with one row of Pascal's triangle, updated in place"
  },
  'perm-rank': {
    kind: 'Step through',
    title: 'The rank of a word among its permutations, position by position'
  },
  'carry-add': {
    kind: 'Step through',
    title: 'Adding two numbers with XOR and the carries moved left'
  },
  'bit-columns': {
    kind: 'Step through',
    title: 'The bits that differ over all pairs, one bit position at a time'
  },
  'bit-cycles': {
    kind: 'Step through',
    title: 'The 1 bits of 0 to A, from the cycle of each bit position'
  },
  'long-division': {
    kind: 'Step through',
    title: 'Dividing with shifts: binary long division'
  },
  'fib-doubling': {
    kind: 'Step through',
    title: 'Fibonacci by doubling: the pair for n from the pair for n // 2'
  },
  'gray-xor': {
    kind: 'Step through',
    title: 'The Gray code as i ^ (i >> 1), one bit changing each time'
  },
  'db-btree-vs-lsm': {
    kind: 'Playground',
    title: 'B-Tree vs. LSM-Tree write, read, and space amplification'
  },
  'db-isolation-anomalies': {
    kind: 'Playground',
    title: 'SQL isolation levels vs. concurrency anomalies'
  },
  'boe-capacity-calculator': {
    kind: 'Playground',
    title: 'Back-of-the-envelope QPS, bandwidth, and storage math'
  },
  'cache-eviction-lab': {
    kind: 'Playground',
    title: 'LRU vs. LFU vs. FIFO eviction on a 3-slot cache'
  },
  'cache-stampede-guard': {
    kind: 'Playground',
    title: 'Cache stampede protection: None vs. Singleflight vs. Jittered TTL'
  },
  'queueing-utilization': {
    kind: 'Playground',
    title: 'M/M/1 queueing utilization vs. tail wait time'
  },
  'quorum-rw-calculator': {
    kind: 'Playground',
    title: 'Dynamo N / W / R quorum overlap and fault tolerance'
  },
  'kafka-partition-lag': {
    kind: 'Playground',
    title: 'Kafka partitions vs. consumer group parallelism'
  },
  'ols-fit-lab': {
    kind: 'Playground',
    title: 'Fit a line through points you can move'
  },
  'gd-contour-lab': {
    kind: 'Playground',
    title: 'Walk downhill on the loss surface'
  },
  'strides-lab': {
    kind: 'Playground',
    title: 'See which bytes an array operation reads'
  },
  'broadcast-lab': {
    kind: 'Playground',
    title: 'Will these two shapes broadcast?'
  },
  'sum-lab': {
    kind: 'Playground',
    title: 'Four ways to add a million numbers'
  },
  'missing-lab': {
    kind: 'Playground',
    title: 'Blank part of a real column and handle it'
  },
  'chart-story-lab': {
    kind: 'Playground',
    title: 'One data set, two stories: bin width and axis baseline'
  },
  'csv-guess-lab': {
    kind: 'Playground',
    title: 'What read_csv does to a column of text'
  },
  'cleaner-mistakes-lab': {
    kind: 'Playground',
    title: 'Put the capstone mistakes back, one at a time'
  },
  'row-group-lab': {
    kind: 'Playground',
    title: 'Which Parquet row groups can a filter skip?'
  },
  'groupby-lab': {
    kind: 'Playground',
    title: 'Group totals, missing keys and the mean of means'
  },
  'split-lab': {
    kind: 'Playground',
    title: 'One feature, two splits: random quarters against the last quarters'
  },
  'cv-fold-lab': {
    kind: 'Playground',
    title: 'Cut the iris flowers into folds and read the score of each'
  },
  'calibration-lab': {
    kind: 'Playground',
    title: 'Repair the probabilities of a real model'
  },
  'threshold-lab': {
    kind: 'Playground',
    title: 'Learn a threshold on real tumour samples, and score it on samples it never saw'
  },
  'review-lab': {
    kind: 'Playground',
    title: 'Who gets followed up? Four scorers on 111 real patients'
  },
  'bias-variance-lab': {
    kind: 'Playground',
    title: 'Fit a polynomial to a sample of patients and watch the fit move'
  },
  'baseline-decisions-lab': {
    kind: 'Playground',
    title: 'Which baseline decisions change the verdict'
  },
  'leak-lab': {
    kind: 'Playground',
    title: 'Pick the best features of pure noise: before the folds, or inside them'
  },
  'base-rate-lab': {
    kind: 'Playground',
    title: 'Move the threshold and the base rate on 569 real tumours'
  },
  'm2-chain-rule-lab': {
    kind: 'Playground',
    title: 'The chain rule on one tumour, checked by finite differences'
  },
  'bayes-tests-lab': {
    kind: 'Playground',
    title: 'Run three real tests on 569 tumours and watch the base rate move the posterior'
  },
  'm2-matrix-map-lab': {
    kind: 'Playground',
    title: 'What a 2 by 2 matrix does to the plane'
  },
  'm2-curvature-lab': {
    kind: 'Playground',
    title: 'Curvature of a bowl: Hessian, eigenvalues and the safe step'
  },
  'mle-map-curve': {
    kind: 'Playground',
    title: 'Pull a maximum-likelihood estimate with a prior: the likelihood and the posterior side by side'
  },
  'm2-norm-cosine-lab': {
    kind: 'Playground',
    title: 'Nearest by distance, nearest by angle'
  },
  'letter-entropy-lab': {
    kind: 'Playground',
    title: 'Type some text and see its entropy, cross-entropy and KL divergence under four languages'
  },
  'm2-optimizer-race-lab': {
    kind: 'Playground',
    title: 'Optimizer race: gradient descent, momentum and Adam on one bowl'
  },
  'm2-svd-rank-lab': {
    kind: 'Playground',
    title: 'Rebuild a digit from a few SVD terms'
  },
  'm2-optimizer-capstone-lab': {
    kind: 'Playground',
    title: 'Optimiser capstone: six mistakes, seven checks'
  },
  'm3-softmax-lab': {
    kind: 'Playground',
    title: 'Softmax, one-vs-rest and the shift that breaks the naive formula'
  },
  'poly-reach-lab': {
    kind: 'Playground',
    title: 'Fit a polynomial to the slower cars and see how far it reaches'
  },
  'm3-credit-baseline-lab': {
    kind: 'Playground',
    title: 'Credit baseline: six mistakes, eight checks'
  },
  'm3-kernel-surface-lab': {
    kind: 'Playground',
    title: 'Kernel SVM: the decision surface as a sum of kernel terms'
  },
  'm3-fraud-threshold-lab': {
    kind: 'Playground',
    title: 'A rare-event threshold: fraud rate, cost of a miss and who gets flagged'
  },
  'reg-path-lab': {
    kind: 'Playground',
    title: 'Turn up the penalty on 442 patients: ridge, lasso, elastic net'
  },
  'm3-margin-lab': {
    kind: 'Playground',
    title: 'Slide C and delete flowers: which ones hold the line in place'
  },
  'logit-odds-lab': {
    kind: 'Playground',
    title: 'Fit the shuttle O-ring data yourself: weights, log-loss and odds ratios'
  },
  'nn-backprop-stepper': {
    kind: 'Playground',
    title: 'Backpropagation, one stage at a time'
  },
  'loss-gradient-lab': {
    kind: 'Playground',
    title: 'One wrong logit, three losses: how hard does each push?'
  },
  'autograd-tape-lab': {
    kind: 'Playground',
    title: 'Autograd tape: the value and gradient of every node of a formula'
  },
  'perceptron-trainer': {
    kind: 'Playground',
    title: 'Train a perceptron one update at a time and compare the mistakes with Novikoff\'s bound'
  },
  'activation-lab': {
    kind: 'Playground',
    title: 'Activation explorer: the function and its slope'
  },
  'digits-curves-lab': {
    kind: 'Playground',
    title: 'Training curves of a small network on the digits data'
  },
  'hidden-fold': {
    kind: 'Playground',
    title: 'Fold the XOR square with two hidden units and see whether one line can then separate it'
  },
  'shape-tracer': {
    kind: 'Playground',
    title: 'Shape tracer: a batch through the layers'
  },
  'graph-modes-lab': {
    kind: 'Playground',
    title: 'One graph, two sweeps: reverse mode against forward mode'
  },
  'nn-relu-bumps': {
    kind: 'Playground',
    title: 'Width and depth: how many ReLU units does a curve need'
  },
  'genai-word-vectors': { kind: 'Playground', title: 'Word vectors from counting: a map and the king minus man plus woman test' },
  'genai-attention-map': { kind: 'Playground', title: 'Attention for one word: scores, softmax and the weighted sum' },
  'genai-block-steps': { kind: 'Step through', title: 'One transformer block on four tokens' },
  'genai-dilution': { kind: 'Playground', title: 'One score among n positions: the weight it keeps and the cost of the n by n table' },
  'genai-dk-scale': { kind: 'Playground', title: 'Why attention divides by the square root of the head width' },
  'genai-mask-grid': { kind: 'Playground', title: 'Attention masks: what a token may read, and zero against minus infinity' },
  'genai-next-token': { kind: 'Playground', title: 'The next token: temperature, top-k and top-p' },
  'genai-token-explorer': { kind: 'Playground', title: 'Type text and see it cut into tokens with ids' },
  'genai-bpe-trainer': { kind: 'Step through', title: 'Byte-pair encoding trained one merge at a time' },
  'genai-vocab-budget': { kind: 'Playground', title: 'The parameter cost of a vocabulary, from the config' },
  'genai-special-parse': { kind: 'Playground', title: 'Special-token strings: a forged turn, a cut and a stop list' },
  'genai-citation-gate': { kind: 'Playground', title: 'A citation gate: which claims it lets through and which it cannot see' },
  'genai-stack-load': { kind: 'Playground', title: 'Cost, waiting time, retries and a review loop in the GenAI stack' },
  'genai-context-cut': { kind: 'Playground', title: 'The silent context cut: a prompt longer than the window' },
  'genai-valid-levels': { kind: 'Playground', title: 'Four levels of valid: one model reply and the refund scorecard' },
  'genai-chat-template': { kind: 'Playground', title: 'Chat templates: the exact prompt of four families and the tokens around every message' },
  'genai-context-window': { kind: 'Playground', title: 'The window budget, the KV cache of a request and the cost of attention' },
  'genai-cache-breakeven': { kind: 'Playground', title: 'Prompt-cache arithmetic: when a write pays back, a slow stream and a burst' },
  'genai-position-shuffle': { kind: 'Playground', title: 'Shuffle the words: does attention notice the order?' },
  'genai-swiglu': { kind: 'Step through', title: 'A gated feed-forward network: gate, up, product, down' },
  'genai-norm': { kind: 'Playground', title: 'LayerNorm against RMSNorm: what each one drops' },
  'genai-moe-router': { kind: 'Playground', title: 'Route one token to its top-k experts: gate weights, total against active parameters' },
  'genai-ma-board': { kind: 'Step through', title: 'Two agents write one record under three rules, one step at a time: a blind put loses a change, field writes keep both, a version check refuses and retries' },
  'genai-ma-vote': { kind: 'Playground', title: 'What a majority of n calls buys: move n and how unlike the questions are, then read the lesson\'s measured vote on real samples next to independence' },
  'genai-ma-shapes': { kind: 'Playground', title: 'Seven orchestration shapes for k subtasks: calls, levels, seconds and the chance every call succeeds, with the lesson\'s recorded prompt tokens as k doubles' },
  'genai-ma-spawn': { kind: 'Playground', title: 'A planner that splits into b parts to depth d, paid from a ledger: set a call or depth limit, and refuse, degrade or share the budget' },
  'genai-ma-chain': { kind: 'Playground', title: 'The chance a chain of agents works, p^n x c^(n-1): move stage and handoff quality, see what each specialist must reach to beat one agent, and what a check buys' },
  'genai-ma-waves': { kind: 'Playground', title: 'Sixteen workers and a 400 ms straggler against a limit on workers in flight: a slot timeline, a quorum of 14, and the lesson\'s recorded wall times beside the computed ones' },
  'genai-ma-pingpong': { kind: 'Step through', title: 'A supervisor loop with two workers that each need the other, one node run at a time: 25 runs to the recursion error, or 8 with a guard that counts pairs' },
  'genai-ma-handoff': { kind: 'Playground', title: 'Type a conversation of A, B and C turns and count calls and tokens read under a swarm and under a supervisor, beside the lesson\'s six conversations' },
  'genai-rag-bm25': { kind: 'Playground', title: 'BM25 on the lesson\'s four documents: move k1 and b, type a query, and see each term\'s contribution, the ranking and how fast a repeated word saturates' },
  'genai-rag-fusion': { kind: 'Playground', title: 'Merge a keyword list and a vector list by rank and by score: the lesson\'s five chunks, k and alpha, and the stuffed page that wins the score merge' },
  'genai-rag-budget': { kind: 'Step through', title: 'Pack ten ranked chunks into a token budget one at a time: stop at the first misfit or skip it, and see a draft slip in until the status filter drops it' },
  'genai-rag-metrics': { kind: 'Playground', title: 'Reorder and regrade a ranked list and read hit rate, recall, precision, reciprocal rank, average precision and three nDCGs, then a slice gate that fails on one slice' },
  'genai-emb-metrics': { kind: 'Playground', title: 'Score one query against four documents by dot product, cosine and L2 distance, edit the vectors, divide by length, and move a threshold between metrics' },
  'genai-emb-concentration': { kind: 'Playground', title: 'Slide the vector size from 2 to 1,024 numbers and see the distances from a query bunch together, with the lesson\'s seeded run and a 5-degree sheet' },
  'genai-emb-overlap': { kind: 'Playground', title: 'Slide an answer along windows of W tokens with an overlap of O and see when it is cut, with the exact survival over every start position' },
  'genai-emb-ivf': { kind: 'Step through', title: 'Probe the lists of a toy IVF index one by one for a query and watch recall@10 and the vectors scored grow, next to the lesson\'s table of 50 queries' },
  'genai-prompt-prefix': { kind: 'Step through', title: 'Four requests against a prefix cache: a timestamp first reuses nothing, after the policy 288 of 408 tokens, and where one changed token falls' },
  'genai-prompt-vote': { kind: 'Playground', title: 'The vote of n chains: the exact majority for two answers and the lesson\'s seeded simulation with wrong answers spread over k values' },
  'genai-prompt-fence': { kind: 'Playground', title: 'Write an attack inside a fenced document: which of four fences a toy reader obeys, and the odds of guessing a nonce' },
  'genai-prompt-chain': { kind: 'Playground', title: 'A chain of stages with and without a retrying gate, the lesson\'s seeded simulation beside its formulas, and the token bill of a transcript' },
  'genai-api-budget': { kind: 'Playground', title: 'A reasoning model\'s output limit: effort, task difficulty and limit decide whether the hidden tokens leave room for a visible answer' },
  'genai-api-stream': { kind: 'Playground', title: 'What streaming changes: the wait for the first word with and without it, along the whole answer, and the bytes its chunks cost' },
  'genai-api-route': { kind: 'Playground', title: 'A model router: edit the request and see which model each hard constraint removes before the cheapest of the rest is chosen, or the refusal' },
  'genai-api-bucket': { kind: 'Step through', title: 'A token bucket request by request: the burst a bucket of one refuses and a bucket of sixty takes, and the refill table' },
  'genai-lc-crash': { kind: 'Playground', title: 'A crash in step k of a job: the calls a chain makes when it is run again against a graph resumed from its checkpoint' },
  'genai-lc-reducer': { kind: 'Playground', title: 'What a reducer does to a node\'s writes: the list that doubles when a node returns the whole state, and two parallel writes of 3 and 5' },
  'genai-lc-recursion': { kind: 'Playground', title: 'What the recursion limit counts: node runs for a loop with k tool calls, a loop that never stops, and the soft landing' },
  'genai-lc-resume': { kind: 'Step through', title: 'Pause and resume: interrupt() ends the call, and the node that asked starts again from its first line' },
  'genai-lc-memory': { kind: 'Playground', title: 'What a memory strategy sends over twenty turns, and which window still holds the name' },
  'genai-lc-tools': { kind: 'Playground', title: 'Seven tool calls through the tool node: which come back as messages, which end the run, and who the runtime says the user is' },
  'genai-lc-fusion': { kind: 'Playground', title: 'Rank fusion with a keyword weight: re-order the lesson\'s example and read the recorded recall of dense, keyword and fused retrieval' },
  'genai-lc-runaway': { kind: 'Step through', title: 'A model that never stops: step the agent against a recursion limit and watch the tokens sent grow with the square of the laps' },
  'genai-lc-retry': { kind: 'Playground', title: 'Stack a worker, a framework retry and the SDK retries on one failing call and see the requests multiply, next to the lesson\'s recorded run' },
  'genai-lc-trim': { kind: 'Playground', title: 'Cut a nine-message history by position, by trim_messages or by hand and see which tool messages lose their call' },
  'genai-lc-repair': { kind: 'Playground', title: 'The repair loop: the chance a reply parses and the repairs allowed against expected model calls and the failure rate, formula and simulation' },
  'genai-lc-stream': { kind: 'Step through', title: 'Where a stream stops: what the caller has received after each 50 ms through four chains' },
  'genai-agent-breaker': { kind: 'Playground', title: 'A circuit breaker on a fake clock: closed, open, half-open, and which calls reach the failing service' },
  'genai-agent-guards': { kind: 'Step through', title: 'The agent loop and its six guards, one turn at a time, and which guard ends the run' },
  'genai-agent-plan': { kind: 'Playground', title: 'A plan as a dependency graph: waves, the critical path and the slack of each task' },
  'genai-agent-memory': { kind: 'Playground', title: 'Retrieval score tuner: relevance, recency and importance weights re-rank the lesson\'s memories' },
  'genai-agent-reflect': { kind: 'Playground', title: 'Does a second look pay? A critique pass, an oracle gate and what K attempts cost' },
  'genai-agent-gate': { kind: 'Step through', title: 'An approval gate step by step: risk tiers, a denial, and a day of reviewer time' },
  'genai-agent-patterns': { kind: 'Playground', title: 'Seven agent patterns counted in calls, tokens and critical-path seconds' },
  'genai-agent-cache': { kind: 'Playground', title: 'A twelve-call run against a prompt cache: what hits and what one change at the front costs' },
  'genai-agent-cost': { kind: 'Playground', title: 'Workflow or agent: cost per resolved request, the coverage where they break even, and what taking over by a person costs' },
  'genai-agent-react': { kind: 'Step through', title: 'The ReAct loop call by call: each call re-reads the whole text so far, and the input bill of a longer run' },
  'genai-agent-schema': { kind: 'Playground', title: 'Type the arguments of a tool call and read the messages the validator sends back to the model' },
  'genai-agent-ledger': { kind: 'Playground', title: 'Cut a tool-calling history to a window and see which tool messages lose their call and which calls lose their result' },
  'genai-reward-pairs': { kind: 'Playground', title: 'The reward-model loss on one comparison and on a ranking of four answers' },
  'genai-kl-leash': { kind: 'Playground', title: 'Toy PPO against a flawed reward at a KL coefficient you choose' },
  'genai-dpo-tabular': { kind: 'Step through', title: 'DPO on four answers, update by update, to the exact optimum' },
  'genai-tp-split': { kind: 'Playground', title: 'Cut an MLP across GPUs: columns then rows, the all-reduce, and what NVLink or PCIe costs' },
  'genai-pipeline-schedule': { kind: 'Step through', title: 'A pipeline timeline tick by tick: micro-batches, the bubble and 1F1B' },
  'genai-cloud-cost': { kind: 'Playground', title: 'From dollars an hour to dollars per million tokens: batch, efficiency and utilisation' },
  'genai-bit-fields': { kind: 'Playground', title: 'Sign, exponent and mantissa of FP32, FP16 and BF16: type a number or click the bits' },
  'genai-online-softmax': { kind: 'Step through', title: 'Online softmax: the running maximum and sum, chunk by chunk, and the bug of leaving out the rescale' },
  'genai-ring-allreduce': { kind: 'Step through', title: 'Ring all-reduce: reduce-scatter then all-gather, step by step, and what it costs a 7B model' },
  'genai-roofline-batch': { kind: 'Playground', title: 'Decode step time against batch size: memory-bound, then compute-bound, on three GPUs' },
  'genai-vram-ledger': { kind: 'Playground', title: 'The VRAM ledger: weights, gradients, optimizer states and KV cache against a 6 GiB and an 80 GiB card' },
  'genai-config-memory': { kind: 'Playground', title: 'From config.json to bytes: parameters, weights at 16, 8 and 4 bits, KV cache and a serving plan' },
  'genai-lora-size': { kind: 'Playground', title: 'The size of a LoRA adapter against its rank, and the training memory it saves' },
  'genai-nf4-quantizer': { kind: 'Playground', title: 'NF4 against even 4-bit levels: where a weight lands and the error by block size' },
  'genai-quant-block': { kind: 'Playground', title: 'Quantize one block of 32 weights to Q8_0 and Q4_0, step by step' },
  'genai-power-law-fit': { kind: 'Playground', title: 'Fit a power law to the smallest runs, then predict the rest: how the exponent moves' },
  'genai-budget-split': { kind: 'Playground', title: 'Split one training budget between parameters and tokens: the loss curve and four rules' },
  'genai-sft-label-mask': { kind: 'Playground', title: 'Which tokens of an SFT example carry loss: labels, padding and the loss denominator' },
  'genai-capacity': { kind: 'Playground', title: 'Capacity factor: dropped tokens against empty slots, and the balancing loss' },
  'genai-experts-touched': { kind: 'Playground', title: 'How many experts a batch touches, and the weights one decoding step reads' },
  'genai-kv-heads': { kind: 'Playground', title: 'Query heads, key/value heads and the cache they leave behind' },
  'genai-param-count': { kind: 'Playground', title: 'Counting a GPT model: parameters by part, and the gap between GPT-1 and GPT-2' },
  'genai-scaling-fit': { kind: 'Playground', title: 'Predictable scaling: fit small runs, predict the big one' },
  'genai-supervised-positions': { kind: 'Playground', title: 'Which positions give a training signal, and what the cache saves' },
  'genai-sinusoid': { kind: 'Playground', title: 'The sinusoidal table: wavelengths and the shift test' },
  'genai-rope': { kind: 'Playground', title: 'Rotate the query and the key: the score depends on the offset' },
  'genai-training-pairs': { kind: 'Playground', title: 'Free training pairs from one sentence: causal, masked, and the label-shift bug' },
  'genai-mlm-masking': { kind: 'Playground', title: 'BERT\'s input corruption: which words are chosen and what each becomes' },
  'genai-bi-vs-cross': { kind: 'Playground', title: 'Bi-encoder search, a threshold and a cross-encoder re-rank, on stored scores' },
  'genai-utf8-stream': { kind: 'Step through', title: 'A token cuts a character: decoding a stream byte by byte' },
  'ml-tree-split-lab': { kind: 'Playground', title: 'Decision tree split explorer: Gini vs Entropy across thresholds' },
  'ml-gbdt-residual-lab': { kind: 'Step through', title: 'Gradient boosting stepper: residual fitting and learning rate' },
  'ml-feature-leakage-lab': { kind: 'Playground', title: 'Feature pipeline leakage: full-dataset fit vs inside-fold fit' },
  'ml-kmeans-lab': { kind: 'Step through', title: 'K-Means clustering: Lloyd iterations, centroids and WCSS' },
  'ml-ts-split-lab': { kind: 'Playground', title: 'Time-series validation: expanding window vs random split and horizon error' },
  'ml-recsys-ndcg-lab': { kind: 'Playground', title: 'Ranking metrics live: reorder candidates and watch NDCG and MRR move' },
  'ml-bandit-lab': { kind: 'Playground', title: 'Multi-armed bandits: epsilon-greedy vs UCB1 vs Thompson sampling' },
  'ml-drift-psi-lab': { kind: 'Playground', title: 'Feature drift monitor: shift production data and watch PSI thresholds' },
  'ml-ab-power-lab': { kind: 'Playground', title: 'A/B test power, sample size per arm, and peeking false-positive inflation' },
  'ml-opt-step-lab': { kind: 'Playground', title: 'Optimization step size and conditioning: GD vs Momentum vs Newton' },
  'ml-fairness-tradeoff-lab': { kind: 'Playground', title: 'Fairness impossibility: demographic parity vs equal opportunity vs calibration' },
  'ml-causal-confounder-lab': { kind: 'Playground', title: 'Causal backdoor adjustment: naive correlation vs stratified ATE' },
  'nn-init-gradient-lab': { kind: 'Playground', title: 'Deep network initialization: Naive vs Xavier vs Kaiming He gradient flow' },
  'nn-conv-shape-lab': { kind: 'Playground', title: '2D convolution output shape, parameter count, and MACs calculator' },
  'nn-rnn-gate-lab': { kind: 'Playground', title: 'Vanilla RNN vs LSTM gradient survival across sequence length' },
  'nn-vae-elbo-lab': { kind: 'Playground', title: 'VAE ELBO and beta-VAE: reconstruction loss vs KL divergence' },
  'nn-gnn-vit-lab': { kind: 'Playground', title: 'GNN over-smoothing across depth vs ViT patch token scaling' },
  'nn-quant-amp-lab': { kind: 'Playground', title: 'Model precision and quantization: FP32 vs BF16 vs INT8 vs INT4 VRAM and speed' },
  'nn-optimizer-race-lab': { kind: 'Playground', title: 'Optimizer race on an anisotropic bowl: SGD, Momentum, RMSprop, and Adam' },
  'nn-norm-dropout-lab': { kind: 'Playground', title: 'BatchNorm vs LayerNorm vs RMSNorm and inverted dropout scaling' },
  'nn-pooling-receptive-lab': { kind: 'Playground', title: '2x2 Max vs Average pooling and ResNet skip gradient survival' },
  'nn-lstm-attention-lab': { kind: 'Playground', title: 'LSTM gate memory retention and scaled vs unscaled self-attention' },
  'nn-diffusion-gan-lab': { kind: 'Playground', title: 'Diffusion Linear vs Cosine noise schedule and GAN generator gradient magnitude' },
  'nn-quant-batch-lab': { kind: 'Playground', title: 'Weight quantization (FP32/FP16/INT8) and dynamic batching throughput vs latency' },
  'learn-chmod-lab': { kind: 'Playground', title: 'Linux permissions: interactive chmod octal, symbolic, and umask calculator' },
  'learn-docker-layer-lab': { kind: 'Playground', title: 'Docker layer cache and multi-stage image size explorer' },
  'learn-k8s-rollout-lab': { kind: 'Playground', title: 'Kubernetes RollingUpdate maxSurge/maxUnavailable and HPA replica calculator' },
  'learn-dns-tcp-lab': { kind: 'Playground', title: 'Network handshake latency: DNS + TCP + TLS 1.2 vs TLS 1.3 vs Keep-Alive' },
  'learn-cidr-route-lab': { kind: 'Playground', title: 'VNet & subnet CIDR calculator: usable IPs under Azure vs RFC rules' },
  'learn-container-scale-lab': { kind: 'Playground', title: 'Container autoscaling: replicas, scale-to-zero cold starts, and idle cost' },
  'learn-git-merge-lab': { kind: 'Playground', title: 'Git integration strategies: Merge (--no-ff) vs Rebase vs Squash commit graph' },
  'learn-tf-state-lab': { kind: 'Playground', title: 'Terraform state locking and cloud drift detection explorer' },
  'learn-cicd-canary-lab': { kind: 'Playground', title: 'CI/CD progressive delivery: canary weight, SLO error rate, and rollback gate' },
  'learn-sec-policy-lab': { kind: 'Playground', title: 'Kubernetes Pod Security & OPA Gatekeeper admission policy checker' },
  'learn-obs-budget-lab': { kind: 'Playground', title: 'Observability SLO burn rate and multi-window alerting calculator' },
  'learn-mesh-traffic-lab': { kind: 'Playground', title: 'Service mesh retry amplification across multi-hop call chains' },
  'learn-backup-rpo-rto-lab': { kind: 'Playground', title: 'Stateful database backups: snapshot-only vs WAL archiving RPO and RTO' },
  'learn-identity-token-lab': { kind: 'Playground', title: 'Workload auth: static client secrets vs Managed Identity vs OIDC federation' },
  'learn-supply-chain-slsa-lab': { kind: 'Playground', title: 'Supply-chain security: SBOM, Cosign signature, SLSA provenance, and CVE gate' },
  'learn-finops-unit-lab': { kind: 'Playground', title: 'Cloud FinOps: commitment discounts vs compute utilization waste' },
  'learn-dr-chaos-lab': { kind: 'Playground', title: 'Disaster recovery spectrum: RPO, RTO, cost, and chaos failover readiness' },
  'learn-load-tail-lab': { kind: 'Playground', title: 'Performance fan-out tail latency: probability of slow leaf calls across N services' },
  'lld-solid-coupling-lab': { kind: 'Playground', title: 'SOLID & Dependency Inversion: concrete coupling vs injected interface' },
  'lld-pattern-selector-lab': { kind: 'Playground', title: 'Design patterns: match design symptoms to GoF patterns and misuse traps' },
  'lld-concurrency-lock-lab': { kind: 'Playground', title: 'LLD concurrency: check-then-act race vs optimistic CAS vs pessimistic hold' },
  'tree-builder-lab': {
    kind: 'Playground',
    title: 'Grow a decision tree one cut at a time: Gini of the two groups and the drop'
  }
};

/** Whether `name` is one of the pieces (not an inherited property of the object). */
export const isPlay = (name) => Object.hasOwn(PLAYS, name);
