/**
 * Generates publication-grade, Python-focused PDFs for:
 * - LLD Machine Coding Case Studies (content/lld/12..18 + combined book)
 * - LLD Concurrency, API Design, Anti-Patterns & Interview Playbooks (10, 19, 20, 21, 27 + combined book)
 */
import { buildPdf, withBrowser } from './gen-pdf.mjs';
import { LLD_ADVANCED_EXTRAS } from './lld-advanced-pdf-extras.mjs';

const OUT_DIR = 'webapp/public/notes/lld-study-pack';

const CASE_STUDY_DOCS = [
  {
    outPath: `${OUT_DIR}/lld-case-12-parking-lot-and-elevator.pdf`,
    title: 'Case Study: Parking Lot & Elevator System',
    subtitle: 'Module 12 — Spot Allocation Strategies, SCAN/LOOK Scheduling & Concurrency (Python)',
    category: 'LLD MACHINE CODING',
    files: ['content/lld/12-parking-lot-and-elevator/README.md'],
  },
  {
    outPath: `${OUT_DIR}/lld-case-13-library-and-vending-machine.pdf`,
    title: 'Case Study: Library Management & Vending Machine',
    subtitle: 'Module 13 — State Machines, Inventory Reservations & Fine Calculation (Python)',
    category: 'LLD MACHINE CODING',
    files: ['content/lld/13-library-and-vending-machine/README.md'],
  },
  {
    outPath: `${OUT_DIR}/lld-case-14-tic-tac-toe-and-chess.pdf`,
    title: 'Case Study: Tic-Tac-Toe & Chess Engine',
    subtitle: 'Module 14 — O(1) Win Detection, Piece Move Strategies & Undo History (Python)',
    category: 'LLD MACHINE CODING',
    files: ['content/lld/14-tic-tac-toe-and-chess/README.md'],
  },
  {
    outPath: `${OUT_DIR}/lld-case-15-splitwise-expense-sharing.pdf`,
    title: 'Case Study: Splitwise Expense Sharing',
    subtitle: 'Module 15 — Exact/Percent Splits, Integer Cents & Debt Simplification (Python)',
    category: 'LLD MACHINE CODING',
    files: ['content/lld/15-splitwise-expense-sharing/README.md'],
  },
  {
    outPath: `${OUT_DIR}/lld-case-16-movie-ticket-booking.pdf`,
    title: 'Case Study: Movie Ticket Booking (BookMyShow)',
    subtitle: 'Module 16 — Seat Locking with TTL, Concurrency Guards & Payment Flow (Python)',
    category: 'LLD MACHINE CODING',
    files: ['content/lld/16-movie-ticket-booking/README.md'],
  },
  {
    outPath: `${OUT_DIR}/lld-case-17-ride-sharing.pdf`,
    title: 'Case Study: Ride-Sharing System (Uber/Lyft)',
    subtitle: 'Module 17 — Driver Matching, Surge Pricing Strategies & Trip Lifecycle (Python)',
    category: 'LLD MACHINE CODING',
    files: ['content/lld/17-ride-sharing/README.md'],
  },
  {
    outPath: `${OUT_DIR}/lld-case-18-lru-lfu-cache-and-rate-limiter.pdf`,
    title: 'Case Study: LRU/LFU Cache & Rate Limiter',
    subtitle: 'Module 18 — O(1) Eviction, Token Bucket, Sliding Window & Thread Safety (Python)',
    category: 'LLD MACHINE CODING',
    files: ['content/lld/18-lru-lfu-cache-and-rate-limiter/README.md'],
  },
  {
    outPath: `${OUT_DIR}/lld-machine-coding-complete-guide.pdf`,
    title: 'LLD Machine Coding Case Studies — Complete Guide',
    subtitle: 'Requirements-to-UML + All 7 Machine Coding Case Studies & 60-Minute Playbook (Python)',
    category: 'LLD STUDY PACK — CASE STUDIES',
    files: [
      'content/lld/11-requirements-to-class-diagrams/README.md',
      'content/lld/12-parking-lot-and-elevator/README.md',
      'content/lld/13-library-and-vending-machine/README.md',
      'content/lld/14-tic-tac-toe-and-chess/README.md',
      'content/lld/15-splitwise-expense-sharing/README.md',
      'content/lld/16-movie-ticket-booking/README.md',
      'content/lld/17-ride-sharing/README.md',
      'content/lld/18-lru-lfu-cache-and-rate-limiter/README.md',
    ],
    extraMarkdown: LLD_ADVANCED_EXTRAS.caseStudiesMaster,
  },
];

const INTERVIEW_CONCURRENCY_DOCS = [
  {
    outPath: `${OUT_DIR}/lld-10-concurrency-safe-design.pdf`,
    title: 'Concurrency-Safe Low-Level Design',
    subtitle: 'Module 10 — Locks, Deadlock Prevention, Thread-Safe Collections & Asyncio (Python)',
    category: 'LLD CONCURRENCY',
    files: ['content/lld/10-concurrency-safe-design/README.md'],
  },
  {
    outPath: `${OUT_DIR}/lld-19-api-library-design-and-di.pdf`,
    title: 'API, Library Design & Dependency Injection',
    subtitle: 'Module 19 — Clean SDK Boundaries, Fluent Builders, Versioning & DI (Python)',
    category: 'LLD ARCHITECTURE',
    files: ['content/lld/19-api-library-design-and-di/README.md'],
  },
  {
    outPath: `${OUT_DIR}/lld-20-anti-patterns-and-code-smells.pdf`,
    title: 'Anti-Patterns & Code Smells',
    subtitle: 'Module 20 — God Objects, Anemic Models, Law of Demeter & Refactoring Fixes (Python)',
    category: 'LLD CODE QUALITY',
    files: ['content/lld/20-anti-patterns-and-code-smells/README.md'],
  },
  {
    outPath: `${OUT_DIR}/lld-21-lld-interview-playbook.pdf`,
    title: 'LLD Interview Playbook',
    subtitle: 'Module 21 — 60-Minute Rubric, Requirements Gathering & Trade-off Defense (Python)',
    category: 'LLD INTERVIEW PREP',
    files: ['content/lld/21-lld-interview-playbook/README.md'],
  },
  {
    outPath: `${OUT_DIR}/lld-27-python-interview.pdf`,
    title: 'Python LLD & Internals Interview Guide',
    subtitle: 'Module 27 — Data Model, Descriptors, Protocols, GIL, Asyncio & Memory Traps',
    category: 'PYTHON INTERVIEW PREP',
    files: ['content/lld/27-python-interview/README.md'],
  },
  {
    outPath: `${OUT_DIR}/lld-concurrency-and-interview-guide.pdf`,
    title: 'Concurrency, Architecture & LLD Interview Guide',
    subtitle: 'Concurrency-Safe Design, SDK/DI, Anti-Patterns, LLD Playbook & Python Internals',
    category: 'LLD STUDY PACK — INTERVIEW & CONCURRENCY',
    files: [
      'content/lld/10-concurrency-safe-design/README.md',
      'content/lld/19-api-library-design-and-di/README.md',
      'content/lld/20-anti-patterns-and-code-smells/README.md',
      'content/lld/21-lld-interview-playbook/README.md',
      'content/lld/27-python-interview/README.md',
    ],
    extraMarkdown: LLD_ADVANCED_EXTRAS.concurrencyInterviewMaster,
  },
];

async function main() {
  const allDocs = [...CASE_STUDY_DOCS, ...INTERVIEW_CONCURRENCY_DOCS];
  await withBrowser(async (browser) => {
    for (const doc of allDocs) {
      console.log(`Generating ${doc.outPath}...`);
      await buildPdf(browser, doc);
    }
  });
  console.log(`Done. Generated ${allDocs.length} Case Study & Interview PDFs.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
