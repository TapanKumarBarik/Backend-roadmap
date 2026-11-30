/**
 * Generates publication-grade, Python-focused SOLID and OOP study-pack PDFs into
 * webapp/public/notes/lld-study-pack/.
 */
import { buildPdf, withBrowser } from './gen-pdf.mjs';
import { SOLID_EXTRAS } from './lld-pdf-extras.mjs';

const OUT_DIR = 'webapp/public/notes/lld-study-pack';

const SOLID_DOCS = [
  {
    outPath: `${OUT_DIR}/solid-01-single-responsibility-principle.pdf`,
    title: 'Single Responsibility Principle (SRP)',
    subtitle: 'Module 34.1 — Cohesive Boundaries, Actor Isolation & Refactoring Patterns (Python)',
    category: 'SOLID IN DEPTH',
    files: ['content/lld/34-solid-in-depth/01-single-responsibility-principle/README.md'],
    extraMarkdown: SOLID_EXTRAS.srp,
  },
  {
    outPath: `${OUT_DIR}/solid-02-open-closed-principle.pdf`,
    title: 'Open-Closed Principle (OCP)',
    subtitle: 'Module 34.2 — Extensible Abstractions, Plugin Registries & Strategy Hooks (Python)',
    category: 'SOLID IN DEPTH',
    files: ['content/lld/34-solid-in-depth/02-open-closed-principle/README.md'],
    extraMarkdown: SOLID_EXTRAS.ocp,
  },
  {
    outPath: `${OUT_DIR}/solid-03-liskov-substitution-principle.pdf`,
    title: 'Liskov Substitution Principle (LSP)',
    subtitle: 'Module 34.3 — Behavioral Subtyping, Contract Invariants & Variance Rules (Python)',
    category: 'SOLID IN DEPTH',
    files: ['content/lld/34-solid-in-depth/03-liskov-substitution-principle/README.md'],
    extraMarkdown: SOLID_EXTRAS.lsp,
  },
  {
    outPath: `${OUT_DIR}/solid-04-interface-segregation-principle.pdf`,
    title: 'Interface Segregation Principle (ISP)',
    subtitle: 'Module 34.4 — Role Protocols, Decoupled Clients & Fat-Interface Splitting (Python)',
    category: 'SOLID IN DEPTH',
    files: ['content/lld/34-solid-in-depth/04-interface-segregation-principle/README.md'],
    extraMarkdown: SOLID_EXTRAS.isp,
  },
  {
    outPath: `${OUT_DIR}/solid-05-dependency-inversion-principle.pdf`,
    title: 'Dependency Inversion Principle (DIP)',
    subtitle: 'Module 34.5 — Policy-Mechanism Separation, Ports & Dependency Injection (Python)',
    category: 'SOLID IN DEPTH',
    files: ['content/lld/34-solid-in-depth/05-dependency-inversion-principle/README.md'],
    extraMarkdown: SOLID_EXTRAS.dip,
  },
  {
    outPath: `${OUT_DIR}/solid-06-solid-refactoring-drills.pdf`,
    title: 'SOLID Refactoring Drills',
    subtitle: 'Module 34.6 — End-to-End Code Smells, Diagnosis & Multi-Principle Refactors (Python)',
    category: 'SOLID IN DEPTH',
    files: ['content/lld/34-solid-in-depth/06-solid-refactoring-drills/README.md'],
    extraMarkdown: SOLID_EXTRAS.drills,
  },
  {
    outPath: `${OUT_DIR}/solid-complete-guide.pdf`,
    title: 'SOLID Principles — Complete Study Guide',
    subtitle: 'Foundations, Deep Dives (SRP, OCP, LSP, ISP, DIP), Drills & Master Cheat Sheet (Python)',
    category: 'LLD STUDY PACK — SOLID',
    files: [
      'content/lld/04-solid-principles/README.md',
      'content/lld/34-solid-in-depth/README.md',
      'content/lld/34-solid-in-depth/01-single-responsibility-principle/README.md',
      'content/lld/34-solid-in-depth/02-open-closed-principle/README.md',
      'content/lld/34-solid-in-depth/03-liskov-substitution-principle/README.md',
      'content/lld/34-solid-in-depth/04-interface-segregation-principle/README.md',
      'content/lld/34-solid-in-depth/05-dependency-inversion-principle/README.md',
      'content/lld/34-solid-in-depth/06-solid-refactoring-drills/README.md',
    ],
    extraMarkdown: SOLID_EXTRAS.solidMaster,
  },
];

const OOP_DOCS = [
  {
    outPath: `${OUT_DIR}/oop-01-encapsulation.pdf`,
    title: 'OOP Pillar 1: Encapsulation',
    subtitle: 'Module 29 — Information Hiding, Invariant Enforcement & Defensive Copies (Python)',
    category: 'OOP PILLARS',
    files: ['content/lld/29-oop-pillar-1-encapsulation/README.md'],
  },
  {
    outPath: `${OUT_DIR}/oop-02-abstraction.pdf`,
    title: 'OOP Pillar 2: Abstraction',
    subtitle: 'Module 30 — Essential Contracts, Protocol Boundaries & Implementation Hiding (Python)',
    category: 'OOP PILLARS',
    files: ['content/lld/30-oop-pillar-2-abstraction/README.md'],
  },
  {
    outPath: `${OUT_DIR}/oop-03-inheritance.pdf`,
    title: 'OOP Pillar 3: Inheritance',
    subtitle: 'Module 31 — Is-A Hierarchies, Composition vs Inheritance & C3 MRO (Python)',
    category: 'OOP PILLARS',
    files: ['content/lld/31-oop-pillar-3-inheritance/README.md'],
  },
  {
    outPath: `${OUT_DIR}/oop-04-polymorphism.pdf`,
    title: 'OOP Pillar 4: Polymorphism',
    subtitle: 'Module 32 — Duck Typing, Dynamic Dispatch, Generics & singledispatch (Python)',
    category: 'OOP PILLARS',
    files: ['content/lld/32-oop-pillar-4-polymorphism/README.md'],
  },
  {
    outPath: `${OUT_DIR}/oop-05-uml-class-diagram-relationships.pdf`,
    title: 'UML Class Diagram Relationships',
    subtitle: 'Module 33 — Association, Aggregation, Composition, Dependency & Generalization (Python)',
    category: 'OOP & UML',
    files: ['content/lld/33-uml-class-diagram-relationships/README.md'],
  },
  {
    outPath: `${OUT_DIR}/oop-complete-guide.pdf`,
    title: 'Object-Oriented Programming — Complete Study Guide',
    subtitle: 'Building Blocks, UML Modeling, The Four Pillars & Python Mastery Appendix',
    category: 'LLD STUDY PACK — OOP',
    files: [
      'content/lld/01-classes-objects-and-oop-building-blocks/README.md',
      'content/lld/02-oop-foundations-and-uml/README.md',
      'content/lld/29-oop-pillar-1-encapsulation/README.md',
      'content/lld/30-oop-pillar-2-abstraction/README.md',
      'content/lld/31-oop-pillar-3-inheritance/README.md',
      'content/lld/32-oop-pillar-4-polymorphism/README.md',
      'content/lld/33-uml-class-diagram-relationships/README.md',
    ],
    extraMarkdown: SOLID_EXTRAS.oopMaster,
  },
];

async function main() {
  const allDocs = [...SOLID_DOCS, ...OOP_DOCS];
  await withBrowser(async (browser) => {
    for (const doc of allDocs) {
      console.log(`Generating ${doc.outPath}...`);
      await buildPdf(browser, doc);
    }
  });
  console.log(`Done. Generated ${allDocs.length} PDFs.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
