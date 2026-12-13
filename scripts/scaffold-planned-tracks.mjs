#!/usr/bin/env node
/**
 * Scaffold the "coming soon" tracks and lessons of the 2026-12-13 plan (docs/CONTENT_BACKLOG.md, section 2, rows 1 to 5):
 *
 *   content/cs-core/     a new area: Operating Systems (tracks 00-07), Discrete maths (08), Puzzles (09)
 *   content/genai/20-22  inference engineering beyond vLLM (genai/14 already covers vLLM, batching, the KV cache and AWQ/GPTQ serving)
 *   content/ml/11-12     probability and statistics for ML, optimisation for ML
 *
 * Every lesson page carries the placeholder marker (site.config.json content.placeholderMarker), so the build lists it as planned, shows "Soon" in the
 * track table and keeps it out of the sitemap. A lesson page says nothing about the lesson except what it will cover: a topic list, no claims.
 *
 * Safe to re-run: it never overwrites an existing README.md, so a lesson that has since been written is left alone.
 *   node scripts/scaffold-planned-tracks.mjs          write what is missing
 *   node scripts/scaffold-planned-tracks.mjs --check  only say what would be written
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const content = path.join(root, 'content');
const checkOnly = process.argv.includes('--check');

const MARKER_SENTENCE = '*Content for this module has not been written yet. The notes, diagrams, code you can run and the practice questions are coming soon.*';

const AREAS = {
  'cs-core': { title: 'CS Core: Operating Systems, Maths and Puzzles', short: 'CS Core' },
  genai: { title: 'GenAI Engineering', short: 'GenAI Engineering' },
  ml: { title: 'Machine Learning', short: 'Machine Learning' }
};

/**
 * Each lesson is [title, [what it will cover: three short topics]].
 * @type {{ area: string, dir: string, title: string, blurb: string, lessons: [string, string[]][] }[]}
 */
const TRACKS = [
  // ---------------------------------------------------------------- CS Core: operating systems
  {
    area: 'cs-core', dir: '00-how-a-program-runs', title: 'How a Program Runs',
    blurb: 'What an operating system is for, how source code becomes a process, the CPU and the memory hierarchy, and what happens when a program asks the kernel for something.',
    lessons: [
      ['What an Operating System Does', ['Sharing one machine between many programs', 'Kernel, shell, libraries and applications', 'A map of the tracks that follow']],
      ['From Source Code to a Running Process', ['Compiling, linking and loading', 'What an executable file holds', 'The layout of a process: code, data, heap and stack']],
      ['The CPU and the Memory Hierarchy', ['Registers, caches, RAM and disk: size against speed', 'Why locality of reference matters', 'How long each level takes, in numbers you can feel']],
      ['User Mode, Kernel Mode and System Calls', ['Why the kernel is protected from programs', 'What happens when a program calls read or write', 'What a system call costs']],
      ['Interrupts, Exceptions and Booting', ['Interrupts, traps and faults', 'How the CPU hands control to the operating system', 'From power-on to the first process']],
      ['Watching a Program with strace', ['Listing the system calls a program makes', 'Reading the output to see where the time goes', 'A short lab on the command line']]
    ]
  },
  {
    area: 'cs-core', dir: '01-processes-and-threads', title: 'Processes and Threads',
    blurb: 'What a process is, how processes are created and switched, how threads differ, and how running programs talk to each other.',
    lessons: [
      ['What a Process Is', ['Process state and the process control block', 'The life cycle from new to terminated', 'Process IDs and the process tree']],
      ['Creating Processes: fork, exec and wait', ['fork and exec', 'Parents, children, zombies and orphans', 'A shell pipeline built from processes']],
      ['Context Switching', ['What is saved and restored', 'What a switch costs', 'Why too many runnable processes slow a machine']],
      ['Threads', ['Threads against processes', 'What threads share and what they keep to themselves', 'Kernel threads, user threads and thread pools']],
      ['Inter-Process Communication', ['Pipes, sockets and shared memory', 'Message passing against shared memory', 'Signals']],
      ['Processes, Threads or Async: Choosing for a Backend Service', ['CPU-bound against I/O-bound work', 'Processes, threads and event loops compared', 'A decision you can defend in an interview']]
    ]
  },
  {
    area: 'cs-core', dir: '02-cpu-scheduling', title: 'CPU Scheduling',
    blurb: 'How the operating system chooses which process runs next: the goals, the classic algorithms worked by hand, and how real schedulers balance them.',
    lessons: [
      ['Scheduling Goals and Metrics', ['Turnaround time, waiting time, response time and throughput', 'Preemptive against non-preemptive scheduling', 'Drawing a Gantt chart']],
      ['First Come First Served, Shortest Job First and Priority', ['The convoy effect', 'Shortest job first and shortest remaining time', 'Priority scheduling and starvation']],
      ['Round Robin and Time Slices', ['Choosing the time quantum', 'Response time against context-switch overhead', 'Worked examples']],
      ['Multilevel Queues and Real Schedulers', ['Multilevel feedback queues', 'How a general-purpose scheduler balances fairness and latency', 'Real-time scheduling basics']],
      ['Scheduling Problems for Interviews', ['Computing averages by hand', 'Comparing algorithms on one workload', 'The common variants']]
    ]
  },
  {
    area: 'cs-core', dir: '03-synchronization-and-deadlock', title: 'Synchronization and Deadlock',
    blurb: 'Why shared data breaks without coordination, the tools that fix it (locks, semaphores, monitors), the classic problems, and how deadlock arises and is avoided.',
    lessons: [
      ['Race Conditions and Critical Sections', ['Why unsynchronised shared data breaks', 'The critical-section problem', 'What a correct solution needs']],
      ['Locks and Atomic Instructions', ['Test-and-set and compare-and-swap', 'Spinlocks against sleeping locks', 'Lock contention and its cost']],
      ['Semaphores and Mutexes', ['Counting and binary semaphores', 'Mutex against semaphore', 'Priority inversion']],
      ['Monitors and Condition Variables', ['Waiting for a condition', 'Spurious wakeups', 'The monitor pattern']],
      ['Classic Problems: Producer-Consumer, Readers-Writers, Dining Philosophers', ['Bounded buffer', 'Readers and writers and the fairness choice', 'Dining philosophers and ways out']],
      ['Deadlock: Conditions and Prevention', ['The four conditions', 'Resource-allocation graphs', 'Prevention, avoidance and detection']],
      ["The Banker's Algorithm, Livelock and Starvation", ['Safe and unsafe states', "Working through the banker's algorithm", 'Livelock and starvation']]
    ]
  },
  {
    area: 'cs-core', dir: '04-memory-and-virtual-memory', title: 'Memory and Virtual Memory',
    blurb: 'Address spaces, paging and page tables, the TLB, page faults and replacement, how the heap is managed, and what happens when memory runs short.',
    lessons: [
      ['Address Spaces and Why Virtual Memory Exists', ['Isolation and protection', 'Physical against virtual addresses', 'What the programmer sees']],
      ['Paging and Page Tables', ['Pages and frames', 'Translating an address step by step', 'Multi-level page tables']],
      ['The TLB and the Cost of Translation', ['What the TLB caches', 'Hits, misses and effective access time', 'Huge pages']],
      ['Page Faults and Demand Paging', ['What happens on a page fault', 'Copy-on-write', 'Memory-mapped files']],
      ['Page Replacement Algorithms', ['FIFO, LRU, clock and the optimal algorithm', "Belady's anomaly", 'Counting faults on a reference string']],
      ['The Heap, Fragmentation and malloc', ['Internal and external fragmentation', 'How an allocator manages the heap', 'Leaks and how to find them']],
      ['Thrashing, Swap and Memory Pressure', ['Working sets', 'What the system does when RAM runs out', 'Reading memory numbers on a Linux machine']]
    ]
  },
  {
    area: 'cs-core', dir: '05-files-disks-and-io', title: 'Files, Disks and I/O',
    blurb: 'How files and directories are stored, what disks and SSDs do to performance, how the page cache and fsync work, and the I/O models behind fast servers.',
    lessons: [
      ['Files and File Systems', ['Files, directories and inodes', 'File descriptors and the open file table', 'Links and permissions']],
      ['How a File System Lays Out Data', ['Allocation methods', 'Free-space management', 'Journaling and crash recovery']],
      ['Disks and SSDs', ['Seek time, rotation, sequential against random access', 'How SSDs differ', 'Disk scheduling algorithms']],
      ['I/O, Buffering, the Page Cache and fsync', ['Buffered against direct I/O', 'The page cache', 'What durable means']],
      ['I/O Models: Blocking, Non-Blocking and Async', ['select, poll and epoll', 'Blocking against non-blocking I/O', 'Why event loops scale']],
      ['RAID and Storage Reliability', ['RAID levels', 'Failure and recovery', 'What it means for a database']]
    ]
  },
  {
    area: 'cs-core', dir: '06-virtualization-and-containers', title: 'Virtualization and Containers',
    blurb: 'How virtual machines and hypervisors work, and how containers are built from namespaces, control groups and layered file systems, from the inside.',
    lessons: [
      ['Virtual Machines and Hypervisors', ['What a hypervisor does', 'Hardware support for virtualization', 'Type 1 against type 2']],
      ['Containers from the Inside: Namespaces', ['What a namespace isolates', 'Process, network and mount namespaces', 'A process that thinks it is alone']],
      ['Control Groups and Resource Limits', ['Limiting CPU and memory', 'What happens when a limit is hit', 'Fair sharing between containers']],
      ['Container Images and Layered File Systems', ['Layers and copy-on-write', 'How an image becomes a running container', 'Why image size and layer order matter']],
      ['Isolation, Sandboxing and Security Boundaries', ['Containers against virtual machines', 'Capabilities and system-call filtering', 'Where isolation breaks']],
      ['Build a Container by Hand', ['Start a process in new namespaces', 'Give it a root file system and limits', 'Compare it with a real container runtime']]
    ]
  },
  {
    area: 'cs-core', dir: '07-os-interview-prep-and-capstone', title: 'OS Interview Prep and Capstone',
    blurb: 'The questions operating-systems interviews keep asking, grouped by topic with worked answers, and two small projects that make the ideas concrete.',
    lessons: [
      ['The Questions Every OS Interview Asks', ['A map of the topics and how deep to go', 'Answering in layers: one line, then the mechanism, then the trade-off', 'A checklist to review before an interview']],
      ['Process and Thread Questions', ['Questions with worked answers', 'Follow-ups interviewers add', 'Mistakes to avoid']],
      ['Memory and Paging Questions', ['Address translation by hand', 'Page replacement traces', 'Follow-ups interviewers add']],
      ['Synchronization and Deadlock Questions', ['Writing a correct lock-based solution', 'Spotting a deadlock in code', 'Follow-ups interviewers add']],
      ['Capstone: Write a Tiny Shell', ['Running commands with fork and exec', 'Pipes and redirection', 'Basic job control and tests']],
      ['Capstone: A Scheduler and Page-Replacement Simulator', ['Simulating scheduling algorithms on a workload', 'Simulating page replacement on a reference string', 'Comparing the results with the hand calculations']]
    ]
  },
  // ---------------------------------------------------------------- CS Core: discrete maths and puzzles
  {
    area: 'cs-core', dir: '08-discrete-maths-and-combinatorics', title: 'Discrete Maths and Combinatorics',
    blurb: 'Logic, sets, counting, recurrences, graphs and modular arithmetic: the maths under algorithms, probability and puzzles.',
    lessons: [
      ['Logic and Proofs', ['Propositions and truth tables', 'Direct proof, contradiction and induction', 'Reading and writing a short proof']],
      ['Sets, Relations and Functions', ['Set operations', 'Relations and equivalence classes', 'Functions: one-to-one and onto']],
      ['Counting: Permutations and Combinations', ['The product and sum rules', 'Permutations and combinations', 'Counting with repetition']],
      ['Inclusion-Exclusion and the Pigeonhole Principle', ['Counting overlapping sets', 'The pigeonhole principle and its uses', 'Worked problems']],
      ['Recurrences and Induction', ['Setting up a recurrence', 'Solving common recurrences', 'Proving a formula by induction']],
      ['Graphs for Counting and Paths', ['Graphs, degrees and handshakes', 'Paths, cycles and connectivity', 'Trees and counting them']],
      ['Modular Arithmetic and Number Theory Basics', ['Congruences', 'Greatest common divisor and inverses', 'Where it shows up: hashing and cryptography']],
      ['Discrete Probability from Counting', ['Sample spaces and events', 'Conditional probability by counting', 'Expected value of a count']]
    ]
  },
  {
    area: 'cs-core', dir: '09-puzzles-and-ways-of-thinking', title: 'Puzzles and Ways of Thinking',
    blurb: 'The habits that crack puzzles and interview brain-teasers: small cases, invariants, working backwards, counting information and searching states. Every answer is checked by a program.',
    lessons: [
      ['How to Attack a Puzzle', ['Restating the problem and trying small cases', 'Working backwards', 'Knowing when to stop and look for a pattern']],
      ['Invariants and Parity', ['What stays the same while everything changes', 'Parity arguments', 'Colouring a board']],
      ['Weighing and Coin Puzzles', ['Counting the information a weighing gives', 'Finding the odd coin', 'Why the answer cannot be better']],
      ['Logic Puzzles and Knights and Knaves', ['Truth-tellers and liars', 'Setting up cases systematically', 'Checking a solution by program']],
      ['Probability Puzzles and Paradoxes', ['Birthdays and collisions', 'Conditional probability traps', 'Checking by simulation']],
      ['Game Puzzles and Winning Strategies', ['Winning and losing positions', 'Symmetry strategies', 'Nim']],
      ['River Crossings and State-Space Search', ['Modelling a puzzle as states and moves', 'Breadth-first search over states', 'Finding the shortest solution by program']],
      ['Estimation Puzzles', ['Fermi questions', 'Choosing sensible numbers', 'Checking the answer against reality']]
    ]
  },
  // ---------------------------------------------------------------- GenAI: inference beyond vLLM
  {
    area: 'genai', dir: '20-inference-performance-kernels-and-compilers', title: 'Inference Performance: Kernels and Compilers',
    blurb: 'Where inference time goes inside a GPU, and the tools that remove it: fused attention kernels, CUDA graphs, Triton and compilers. Builds on the serving problem in track 14 and goes below the serving framework.',
    lessons: [
      ['Where Inference Time Goes', ['Compute-bound against memory-bound work', 'The roofline model', 'Reading a GPU profile']],
      ['Attention Kernels and FlashAttention', ['Why attention is limited by memory traffic', 'Tiling and keeping data in fast memory', 'Using a fused attention kernel']],
      ['Kernel Fusion and CUDA Graphs', ['Why launch overhead matters when decoding', 'What a CUDA graph captures', 'Fused kernels']],
      ['Writing a Custom Kernel with Triton', ['The Triton programming model', 'A fused softmax', 'Testing a kernel against PyTorch']],
      ['torch.compile and Graph Compilers', ['What compilation changes', 'Graph breaks and how to find them', 'When compiling does not help']],
      ['Ahead-of-Time Engines', ['Building an optimised engine for one model and GPU', 'What is fixed at build time', 'Trade-offs against a dynamic server']],
      ['Profiling an Inference Server End to End', ['From request to token: a timeline', 'Finding the real bottleneck', 'A profiling checklist']],
      ['Capstone: Speed Up a Decode Loop', ['Measure a baseline', 'Apply two optimisations and measure again', 'Write up what changed and what did not']]
    ]
  },
  {
    area: 'genai', dir: '21-serving-at-scale-parallelism-and-routing', title: 'Serving at Scale: Parallelism and Routing',
    blurb: 'What changes when one GPU is not enough: splitting a model across GPUs, separating prefill from decode, caching across machines, routing requests, scheduling for latency targets and working out cost per token.',
    lessons: [
      ['When One GPU Is Not Enough', ['Memory and throughput limits', 'The ways to split a model', 'What each split costs in communication']],
      ['Tensor Parallelism', ['Splitting a layer across GPUs', 'The communication it needs', 'Where it stops scaling']],
      ['Pipeline Parallelism', ['Splitting a model by layers', 'Bubbles and micro-batches', 'Pipeline against tensor parallelism']],
      ['Expert Parallelism for Mixture-of-Experts Models', ['Routing tokens to experts', 'Load imbalance', 'Communication patterns']],
      ['Splitting Prefill and Decode: Disaggregated Serving', ['Why the two phases want different hardware', 'Moving the KV cache between machines', 'When splitting pays off']],
      ['KV Cache Tiers and Prefix Sharing Across Replicas', ['GPU memory, host memory and disk tiers', 'Sharing common prefixes', 'What a cache hit saves']],
      ['Routing and LLM Gateways', ['Cache-aware routing', 'Fallbacks and rate limits', 'One front door for many models']],
      ['Scheduling for Latency Targets', ['Time to first token and time per output token', 'Admission control and priorities', 'Fair sharing between tenants']],
      ['Cost per Token and Capacity Planning', ['From throughput per GPU to price per million tokens', 'Utilisation and headroom', 'Build against buy']],
      ['Capstone: Size and Design a Serving Fleet', ['Start from a traffic estimate and a latency target', 'Choose parallelism, replicas and caching', 'Write the cost and the failure plan']]
    ]
  },
  {
    area: 'genai', dir: '22-model-compression-and-on-device-inference', title: 'Model Compression and On-Device Inference',
    blurb: 'Making models smaller and cheaper to run: quantisation in depth, pruning, distillation, and running models on a laptop, a phone or in the browser.',
    lessons: [
      ['Where Compression Pays Off', ['Memory, speed and cost: which one you are buying', 'Measuring quality loss', 'A decision guide']],
      ['Weight Quantisation in Depth', ['Calibration and outliers', 'Group sizes and file formats', 'Measuring what you lost']],
      ['KV Cache and Activation Quantisation', ['What can be quantised besides weights', 'Where quality drops first', 'Low-precision number formats']],
      ['Pruning and Sparsity', ['Unstructured against structured pruning', 'Hardware support for sparsity', 'What it gains in practice']],
      ['Distillation for Smaller Serving Models', ['Teacher and student', 'What to distil: outputs, logits or reasoning traces', 'Evaluating the student']],
      ['Running Models on a Laptop and a Phone', ['Local runtimes and model file formats', 'Memory and battery limits', 'Choosing a model size']],
      ['Browser and Edge Inference', ['Running models with WebGPU and WebAssembly', 'Downloading and caching model files', 'What the user pays']],
      ['Cloud or On-Device: Choosing', ['Privacy, latency, cost and offline use', 'Hybrid designs', 'A decision you can defend']],
      ['Capstone: Shrink and Ship a Small Model', ['Pick a task and a baseline', 'Compress and compare', 'Package it to run on a laptop']]
    ]
  },
  // ---------------------------------------------------------------- ML: statistics and optimisation
  {
    area: 'ml', dir: '11-probability-and-statistics-for-ml', title: 'Probability and Statistics for ML',
    blurb: 'The statistics behind evaluation and experiments: samples and populations, the central limit theorem, estimation, confidence intervals, hypothesis tests, the maths of A/B tests and Bayesian inference.',
    lessons: [
      ['From Samples to Populations', ['What a sample tells you', 'Sampling bias', 'Estimating from data']],
      ['The Law of Large Numbers and the Central Limit Theorem', ['Averages settle down', 'Why sums look normal', 'What it means for evaluation metrics']],
      ['Estimation: Bias, Variance and Maximum Likelihood', ['Bias and variance of an estimator', 'Maximum likelihood by example', 'Connection to loss functions']],
      ['Confidence Intervals', ['What an interval does and does not say', 'Intervals for means and proportions', 'Intervals for a model metric']],
      ['Hypothesis Testing, P-Values and Power', ['Null and alternative hypotheses', 'What a p-value is', 'Power and sample size']],
      ['The Maths of A/B Tests', ['Sample size for a target effect', 'Multiple comparisons', 'Peeking and stopping early']],
      ['Bayesian Inference: Priors and Posteriors', ['Bayes rule for parameters', 'Conjugate priors by example', 'Bayesian against frequentist views']],
      ['The Bootstrap and Resampling', ['Resampling to estimate uncertainty', 'Bootstrap confidence intervals', 'Limits of the method']],
      ['Capstone: Analyse an Experiment End to End', ['State the question and the metric', 'Run the tests and intervals', 'Write the conclusion and its limits']]
    ]
  },
  {
    area: 'ml', dir: '12-optimisation-for-ml', title: 'Optimisation for ML',
    blurb: 'The theory behind training: convex sets and functions, why gradient descent converges, constrained optimisation with Lagrange multipliers and the KKT conditions, second-order methods and non-convex landscapes.',
    lessons: [
      ['Optimisation Problems and What Makes Them Hard', ['Objective, variables and constraints', 'Local against global minima', 'Where ML problems sit']],
      ['Convex Sets and Convex Functions', ['Definitions and tests for convexity', 'Why convexity makes problems easy', 'Examples from ML losses']],
      ['Gradient Descent: Convergence and Step Sizes', ['Why gradient descent converges on convex problems', 'Choosing a step size', 'Condition number and slow convergence']],
      ['Constrained Optimisation and Lagrange Multipliers', ['Equality constraints', 'The Lagrangian', 'A worked example']],
      ['Duality and the KKT Conditions', ['Inequality constraints', 'The dual problem', 'KKT conditions, and the link to support vector machines']],
      ['Second-Order Methods: Newton and Quasi-Newton', ['Newton step', 'Why it is expensive', 'Quasi-Newton ideas']],
      ['Stochastic Optimisation: SGD, Momentum and Adaptive Methods', ['Why noise helps and hurts', 'Momentum', 'Adaptive step sizes']],
      ['Non-Convex Landscapes in Deep Learning', ['Saddle points and plateaus', 'Why training still works', 'What the theory does not explain']]
    ]
  }
];

const slugOf = (title) => title.toLowerCase().replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70).replace(/-+$/g, '');
const two = (n) => String(n).padStart(2, '0');

const written = [];
const kept = [];
function put(file, text) {
  if (fs.existsSync(file)) { kept.push(file); return; }
  written.push(file);
  if (checkOnly) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

for (const track of TRACKS) {
  const area = AREAS[track.area];
  const trackDir = path.join(content, track.area, track.dir);
  const trackNo = track.dir.slice(0, 2);
  const lessons = track.lessons.map(([title, covers], i) => ({ title, covers, dir: `${two(i)}-${slugOf(title)}` }));
  if (new Set(lessons.map((l) => l.dir)).size !== lessons.length) throw new Error(`two lessons of ${track.dir} have the same folder name`);

  const rows = lessons.map((l, i) => `| ${two(i)} | [${l.title}](${l.dir}/README.md) | *Soon* |`).join('\n');
  put(path.join(trackDir, 'README.md'), [
    `# Track: ${track.title}`,
    '',
    track.blurb,
    '',
    `Track ${trackNo} of [${area.title}](../README.md). Every lesson below has its page; the notes, diagrams, code you can run and practice questions are being written one lesson at a time, and each lesson is marked *Soon* until then.`,
    '',
    '## Lessons',
    '',
    '| # | Lesson | Status |',
    '|---|--------|--------|',
    rows,
    ''
  ].join('\n'));

  lessons.forEach((l, i) => {
    const prev = lessons[i - 1];
    const next = lessons[i + 1];
    const nav = [prev ? `Previous: [${prev.title}](../${prev.dir}/README.md)` : null, next ? `Next: [${next.title}](../${next.dir}/README.md)` : null, `Track overview: [Track: ${track.title}](../README.md)`].filter(Boolean).join(' · ');
    put(path.join(trackDir, l.dir, 'README.md'), [
      `# ${l.title}`,
      '',
      MARKER_SENTENCE,
      '',
      '> [!NOTE]',
      `> **Coming soon.** This lesson is part of [Track: ${track.title}](../README.md) in [${area.short}](../../README.md). It is being written one lesson at a time: the full notes with diagrams, code you can run, and practice questions.`,
      '',
      '## What it will cover',
      '',
      ...l.covers.map((c) => `- ${c}`),
      '',
      '---',
      '',
      nav,
      ''
    ].join('\n'));
  });
}

console.log(`${checkOnly ? 'would write' : 'wrote'} ${written.length} files, left ${kept.length} that already exist`);
const lessonCount = TRACKS.reduce((n, t) => n + t.lessons.length, 0);
console.log(`${TRACKS.length} tracks, ${lessonCount} lessons`);
for (const area of Object.keys(AREAS)) {
  const mine = TRACKS.filter((t) => t.area === area);
  console.log(`  ${area}: ${mine.length} tracks, ${mine.reduce((n, t) => n + t.lessons.length, 0)} lessons`);
}
