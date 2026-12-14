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
  backend: { title: 'Backend Engineering', short: 'Backend' },
  'system-design': { title: 'System Design Interview Prep', short: 'System design' },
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
  },
  // ---------------------------------------------------------------- ML: responsible ML (the second batch of planned pages, 2026-12-14)
  {
    area: 'ml', dir: '13-explainability-and-fairness', title: 'Explainability and Fairness',
    blurb: 'Why a model needs explaining, the main ways to explain one (importance, partial dependence, SHAP, LIME, counterfactuals), and how to measure and reduce unfairness.',
    lessons: [
      ['Why Explain a Model', ['Debugging, trust and regulation as reasons', 'Interpretable models against explaining black boxes', 'What an explanation can and cannot tell you']],
      ['Global Explanations: Importance and Partial Dependence', ['Permutation importance', 'Partial dependence and ICE plots', 'Where they mislead: correlated features']],
      ['SHAP Values', ['Shapley values from cooperative games', 'Using SHAP on tree and neural models', 'Reading summary and dependence plots']],
      ['LIME and Counterfactual Explanations', ['Local surrogate models', 'What would have to change for a different outcome', 'Comparing the methods']],
      ['Fairness: Definitions and Trade-Offs', ['Group fairness metrics', 'Why the definitions conflict', 'Choosing a definition for a product']],
      ['Measuring and Reducing Bias', ['Slicing metrics by group', 'Pre-processing, in-processing and post-processing methods', 'Checking that a fix did not break something else']],
      ['Model Cards and Documentation', ['What to record about a model', 'Intended use and known limits', 'A template you can reuse']],
      ['Capstone: Audit a Model for Explainability and Fairness', ['Explain a model globally and locally', 'Measure group metrics', 'Write the audit']]
    ]
  },
  {
    area: 'ml', dir: '14-privacy-and-causal-inference', title: 'Privacy and Causal Inference',
    blurb: 'How models leak data and what differential privacy and federated learning do about it, then the move from correlation to cause: causal graphs, adjustment and estimating effects.',
    lessons: [
      ['How Models Leak Data', ['Memorisation and membership inference', 'Extracting training data', 'Why anonymising is not enough']],
      ['Differential Privacy Basics', ['The definition in words', 'Noise, sensitivity and the privacy budget', 'A worked example with counting queries']],
      ['Training with Differential Privacy', ['Clipping and noising gradients', 'Accuracy against privacy', 'Tools and their limits']],
      ['Federated Learning', ['Training without centralising data', 'Communication and heterogeneity', 'What it does and does not protect']],
      ['Correlation, Causation and Confounders', ['Why correlation misleads', 'Confounders, colliders and mediators', 'Randomised experiments as the baseline']],
      ['Causal Graphs and Adjustment', ['Drawing a causal graph', 'Which variables to control for', 'The backdoor idea']],
      ['Estimating Effects from Observational Data', ['Matching and weighting', 'Difference-in-differences', 'Instrumental variables']],
      ['Uplift Modelling and Heterogeneous Effects', ['Who is helped by a treatment', 'Meta-learners', 'Evaluating an uplift model']]
    ]
  },
  // ---------------------------------------------------------------- GenAI: security, context, platforms, LLMOps, AI-assisted development, case studies, interviews
  {
    area: 'genai', dir: '23-ai-security-and-governance', title: 'AI Security and Governance',
    blurb: 'Threat-modelling an LLM application: prompt injection, poisoned retrieval, unsafe tools, leaked data and supply chain, then the policies, audits and regulations around AI, ending in a red-team exercise.',
    lessons: [
      ['The Threat Model for an LLM Application', ['Assets, attackers and entry points', 'Trust boundaries in a RAG or agent system', 'Mapping the published lists of LLM risks onto your system']],
      ['Prompt Injection in Depth', ['Direct and indirect injection', 'Why filtering alone fails', 'Layered defences']],
      ['Securing Retrieval: Poisoning and Access Control', ['Poisoned documents', 'Per-user access control on retrieved content', 'Provenance and review of the knowledge base']],
      ['Securing Tools and Agents', ['Least privilege for tools', 'Confirmation steps and sandboxes', 'Limiting what an agent can spend and touch']],
      ['Data Privacy and Sensitive Information', ['Finding and removing personal data', 'Logging without leaking', 'Retention and deletion']],
      ['Supply Chain: Models, Packages and Data', ['Trusting a model file', 'Dependencies and third-party tools', 'Pinning and verifying']],
      ['AI Governance: Policy, Audits and Regulation', ['What a policy for AI use contains', 'Audits and records', 'The main regulations, and how to find the current rules']],
      ['Capstone: Red-Team an LLM Application', ['Write the threat model', 'Attack it with a test set', 'Fix, retest and report']]
    ]
  },
  {
    area: 'genai', dir: '24-context-engineering', title: 'Context Engineering',
    blurb: 'Deciding what goes into a model\'s context and in what order: budgets, selection, compaction, memory and tool output, and how to test a change to any of them.',
    lessons: [
      ['What Goes into a Context, and Why Order Matters', ['The parts of a context', 'Position and attention effects', 'A map of the techniques that follow']],
      ['Context Budgets and Token Accounting', ['Counting what each part costs', 'Setting a budget per part', 'What to cut first']],
      ['Selecting and Ranking What to Include', ['Retrieval as selection', 'Ranking and filtering', 'Deduplicating overlapping material']],
      ['Compaction and Summarisation', ['Summarising old turns', 'What a summary loses', 'Rolling windows']],
      ['Memory: Short-Term, Long-Term and Retrieved', ['What to remember and for how long', 'Writing and reading memory', 'Forgetting on purpose']],
      ['Tool Results and Long Outputs', ['Trimming tool output before it enters the context', 'Pointers instead of payloads', 'Keeping the model on task over many steps']],
      ['Testing Context Changes', ['An evaluation set for context changes', 'Measuring quality against cost', 'Catching regressions']],
      ['Capstone: Redesign the Context of an Agent', ['Measure a baseline', 'Apply three changes', 'Report quality and cost']]
    ]
  },
  {
    area: 'genai', dir: '25-managed-ai-platforms', title: 'Managed AI Platforms',
    blurb: 'The hosted model and agent services on the major clouds, agent toolkits and prompt-programming frameworks, and how to choose between managed and self-hosted.',
    lessons: [
      ['What a Managed AI Platform Gives You', ['Hosted models behind one API', 'What is managed and what stays yours', 'A map of the main offerings']],
      ['Hosted Model Services on the Major Clouds', ['Calling hosted models', 'Quotas, regions and private networking', 'Fine-tuning and customisation options']],
      ['Managed Agent Services', ['What they take off your hands', 'Tools, memory and orchestration as a service', 'Where they limit you']],
      ["Google's Agent Development Kit", ['The building blocks of an agent', 'Running and deploying an agent', 'Comparison with the frameworks in tracks 11 and 12']],
      ['DSPy: Programming Prompts Instead of Writing Them', ['Signatures and modules', 'Optimising prompts against a metric', 'When it helps and when it does not']],
      ['Managed or Self-Hosted: Choosing', ['Cost, control and lock-in', 'Compliance and data residency', 'A decision you can defend']],
      ['Capstone: Build the Same Assistant Two Ways', ['One version on a managed platform', 'One version you host', 'Compare quality, cost and effort']]
    ]
  },
  {
    area: 'genai', dir: '26-llmops-in-production', title: 'LLMOps in Production',
    blurb: 'Running an LLM application after launch: versioning prompts and models, release gates, rollouts, cost controls, production monitoring and incident response.',
    lessons: [
      ['Versioning Prompts, Models and Datasets', ['What to version and where', 'Reproducing a past answer', 'Change logs people can read']],
      ['Release Gates for LLM Changes', ['Offline evaluation before a release', 'Regression sets', 'Who approves what']],
      ['Rollouts, Canaries and Rollback', ['Shipping a prompt or model change gradually', 'Comparing versions on live traffic', 'Rolling back safely']],
      ['Cost Controls: Caching, Routing and Budgets', ['Caching what can be cached', 'Routing easy requests to cheaper models', 'Budgets and alerts']],
      ['Monitoring Quality and Feedback Loops', ['Signals of quality in production', 'Collecting user feedback', 'Turning failures into test cases']],
      ['Incident Response for LLM Applications', ['What an LLM incident looks like', 'First steps and communication', 'Postmortems']],
      ['Capstone: An LLMOps Runbook', ['Write the release process', 'Write the monitoring and alert plan', 'Walk through a mock incident']]
    ]
  },
  {
    area: 'genai', dir: '27-ai-assisted-development-and-python-for-ai', title: 'AI-Assisted Development and Python for AI',
    blurb: 'Using coding assistants well, the Python habits that AI work needs (typing, data models, async), and serving a model behind a FastAPI service with streaming and tests.',
    lessons: [
      ['Using a Coding Assistant Well', ['Giving it the right context', 'Small steps and checks', 'Where assistants go wrong']],
      ['Reviewing and Testing AI-Written Code', ['What to look for in a review', 'Tests first, then generate', 'Keeping ownership of the design']],
      ['Python Habits for AI Work: Types and Data Models', ['Type hints that catch mistakes', 'Validated data models for model inputs and outputs', 'Configuration and secrets']],
      ['Async Python for Model Calls', ['Why model calls should be async', 'Concurrency limits and timeouts', 'Retries and backoff']],
      ['Serving a Model with FastAPI', ['Routes, request and response models', 'Dependency injection for clients and settings', 'Running it with a production server']],
      ['Streaming Responses', ['Server-sent events', 'Streaming tokens from a model to a client', 'Cancelling a stream']],
      ['Testing and Packaging an AI Service', ['Testing with a fake model', 'Contract tests for prompts and outputs', 'Containerising the service']],
      ['Capstone: A Small AI Service, Built with an Assistant', ['Plan it and write the tests first', 'Build it with an assistant, reviewing each step', 'Report what the assistant got wrong']]
    ]
  },
  {
    area: 'genai', dir: '28-ai-system-design-case-studies', title: 'AI System Design Case Studies and the Design Document',
    blurb: 'Worked designs of complete AI features, from requirements to architecture, evaluation and cost, finishing with a written design document for one of your own.',
    lessons: [
      ['How to Approach an AI Design Problem', ['Requirements for an AI feature', 'Choosing between prompting, retrieval and fine-tuning', 'The parts every design covers']],
      ['Design a Customer-Support Assistant', ['Requirements and risks', 'Architecture and data flow', 'Evaluation and cost']],
      ['Design a Question-Answering System over Company Documents', ['Ingestion and access control', 'Retrieval and answer quality', 'Freshness and evaluation']],
      ['Design a Code-Review Assistant', ['What it should and should not do', 'Context from a repository', 'Measuring usefulness']],
      ['Design a Voice Agent', ['Latency budget from speech to speech', 'Turn-taking and interruptions', 'Fallbacks and handoff to a person']],
      ['Capstone: Write a Design Document for an AI Feature', ['Problem, goals and non-goals', 'Architecture, risks and evaluation plan', 'Rollout, cost and open questions']]
    ]
  },
  {
    area: 'genai', dir: '29-ai-engineer-interview-prep', title: 'AI Engineer Interview Prep',
    blurb: 'The questions AI-engineer interviews ask, grouped by topic with what a strong answer covers, and a mock interview that combines a design round and a coding round.',
    lessons: [
      ['What AI Engineer Interviews Test', ['The rounds and what each looks for', 'How to prepare in layers', 'A checklist for the week before']],
      ['Language Model and Transformer Questions', ['Questions with worked answers', 'Follow-ups interviewers add', 'Mistakes to avoid']],
      ['Retrieval and RAG Questions', ['Questions with worked answers', 'Failure modes and how to debug them', 'Follow-ups interviewers add']],
      ['Agent and Tool-Use Questions', ['Questions with worked answers', 'Reliability and safety follow-ups', 'Follow-ups interviewers add']],
      ['Evaluation, Safety and Production Questions', ['Questions with worked answers', 'Cost, latency and monitoring follow-ups', 'Follow-ups interviewers add']],
      ['Mock Interview: A Design Round and a Coding Round', ['A timed design question', 'A timed coding question', 'Scoring yourself']]
    ]
  },
  // ---------------------------------------------------------------- System design: careers
  {
    area: 'system-design', dir: '24-career-and-behavioural-interviews', title: 'Career and Behavioural Interviews',
    blurb: 'The part of an interview loop that is not a whiteboard: the resume, behavioural questions and stories, negotiating an offer, and running an interview loop from the other side of the table.',
    lessons: [
      ['A Resume and Profile That Gets Interviews', ['What a reader looks for in the first minute', 'Describing impact, not duties', 'Keeping it honest and short']],
      ['What a Behavioural Interview Tests', ['The signals interviewers collect', 'Levels and expectations', 'How answers are scored']],
      ['Answering with Situation, Task, Action and Result', ['The structure and why it works', 'Keeping answers short and specific', 'Practice drills']],
      ['Building a Story Bank', ['Choosing eight stories that cover most questions', 'Adapting one story to many questions', 'Writing each down once']],
      ['Hard Questions: Failure, Conflict and Ambiguity', ['Talking about a mistake', 'Disagreeing with a colleague or manager', 'Working with unclear goals']],
      ['Offers and Negotiation', ['Understanding compensation', 'Negotiating without burning goodwill', 'Comparing offers']],
      ['Running an Interview Loop as the Interviewer', ['Designing questions and a scorecard', 'Avoiding bias', 'Writing feedback others can use']]
    ]
  },
  // ---------------------------------------------------------------- Backend: language fundamentals
  {
    area: 'backend', dir: '18-go-for-backend-engineers', title: 'Go for Backend Engineers',
    blurb: 'Go from the point of view of someone who already builds backends: the language, errors, goroutines and channels, an HTTP service, testing and tooling.',
    lessons: [
      ['Why Go, and How It Differs from Python', ['Compiled, statically typed and deliberately small', 'Modules, packages and the toolchain', 'Reading and running a first service']],
      ['Types, Structs and Interfaces', ['Structs and methods', 'Interfaces satisfied implicitly', 'Composition instead of inheritance']],
      ['Errors and defer', ['Errors as values', 'Wrapping and checking errors', 'defer, panic and recover']],
      ['Goroutines and Channels', ['Starting goroutines', 'Channels for communication', 'select and timeouts']],
      ['Synchronization and Context', ['Mutexes and wait groups', 'Context for cancellation and deadlines', 'Finding races with the race detector']],
      ['Building an HTTP Service', ['The standard library server', 'Routing, middleware and JSON', 'Graceful shutdown']],
      ['Testing, Profiling and Tooling', ['Table-driven tests', 'Benchmarks and profiles', 'Formatting, vetting and linting']],
      ['Capstone: A Small API in Go', ['Design the endpoints', 'Implement and test them', 'Compare with the same API in Python']]
    ]
  },
  {
    area: 'backend', dir: '19-typescript-and-node-for-backend-engineers', title: 'TypeScript and Node.js for Backend Engineers',
    blurb: 'TypeScript and Node.js for building services: the type system, the event loop and async code, an HTTP service, validation, databases and testing.',
    lessons: [
      ['Why TypeScript and Node.js for Backends', ['What Node.js is and is not good at', 'From JavaScript to TypeScript', 'The toolchain: compiler, runtime and package manager']],
      ['The TypeScript Type System', ['Types, interfaces and unions', 'Generics', 'Narrowing and type guards']],
      ['The Event Loop, Promises and async/await', ['How the event loop schedules work', 'Promises and async functions', 'Concurrency and its pitfalls']],
      ['Building an HTTP Service', ['A minimal server', 'Routing and middleware in a framework', 'Configuration and structure']],
      ['Validation and Error Handling', ['Validating input at the edge', 'Typed errors', 'Consistent error responses']],
      ['Working with Databases', ['Drivers and query builders', 'Migrations', 'Connection pooling']],
      ['Testing and Tooling', ['Unit and integration tests', 'Linting and formatting', 'Running in a container']],
      ['Capstone: A Small API in TypeScript', ['Design the endpoints', 'Implement and test them', 'Compare with the same API in Python']]
    ]
  },
  {
    area: 'backend', dir: '20-java-for-backend-engineers', title: 'Java for Backend Engineers',
    blurb: 'Java for building services: the JVM and the language, collections and streams, concurrency including virtual threads, a Spring Boot service, persistence and testing.',
    lessons: [
      ['Java for Backend Engineers: the JVM and the Language', ['How code runs on the JVM', 'The toolchain: build tools and dependencies', 'Reading and running a first service']],
      ['Classes, Interfaces and Generics', ['Classes, records and interfaces', 'Generics', 'Modern language features']],
      ['Collections and Streams', ['Lists, maps and sets', 'The streams API', 'Choosing a collection']],
      ['Concurrency: Threads, Executors and Virtual Threads', ['Threads and executors', 'Shared state and locks', 'Virtual threads']],
      ['Building a Service with Spring Boot', ['Controllers and dependency injection', 'Configuration and profiles', 'Validation and error handling']],
      ['Persistence: JDBC, JPA and Connection Pools', ['Plain JDBC', 'Mapping objects to tables', 'Pools and transactions']],
      ['Testing and Observability', ['Unit and integration tests', 'Logs, metrics and traces', 'Running in a container']],
      ['Capstone: A Small API in Java', ['Design the endpoints', 'Implement and test them', 'Compare with the same API in Python']]
    ]
  },
  {
    area: 'backend', dir: '21-rust-for-backend-engineers', title: 'Rust for Backend Engineers',
    blurb: 'Rust for building services: ownership and borrowing, types and pattern matching, error handling, traits, async with Tokio, and a web service.',
    lessons: [
      ['Why Rust for Backends', ['What Rust gives you and what it costs', 'Cargo and the toolchain', 'Reading and running a first program']],
      ['Ownership and Borrowing', ['Ownership and moves', 'References and lifetimes in practice', 'Reading compiler errors']],
      ['Types, Enums and Pattern Matching', ['Structs and enums', 'Pattern matching', 'Modelling states with types']],
      ['Errors with Result and Option', ['Result and Option', 'The ? operator', 'Error types for libraries and applications']],
      ['Traits and Generics', ['Defining and implementing traits', 'Generics and trait bounds', 'Trait objects']],
      ['Async Rust and Tokio', ['Futures and async functions', 'The Tokio runtime', 'Tasks, channels and cancellation']],
      ['Building a Web Service', ['Routing and extractors', 'State and middleware', 'JSON and a database']],
      ['Capstone: A Small API in Rust', ['Design the endpoints', 'Implement and test them', 'Compare with the same API in Python']]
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
