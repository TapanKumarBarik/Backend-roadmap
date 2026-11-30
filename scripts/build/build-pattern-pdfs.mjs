/**
 * Generates publication-grade, Python-focused Design Patterns study-pack PDFs
 * (30 individual pattern guides, 4 category books, and 1 complete book)
 * into webapp/public/notes/lld-study-pack/.
 */
import { buildPdf, withBrowser } from './gen-pdf.mjs';
import { PATTERN_EXTRAS } from './pattern-pdf-extras.mjs';

const OUT_DIR = 'webapp/public/notes/lld-study-pack';
const BASE = 'content/lld/25-design-patterns-one-at-a-time';

const MODULES = [
  { slug: '01-how-to-answer-any-pattern-question', title: 'How to Answer Any Design Pattern Question', cat: 'INTERVIEW PLAYBOOK', group: 'enterprise' },
  { slug: '02-singleton', title: 'Singleton Pattern', cat: 'CREATIONAL PATTERNS', group: 'creational' },
  { slug: '03-factory-method-and-simple-factory', title: 'Factory Method & Simple Factory', cat: 'CREATIONAL PATTERNS', group: 'creational' },
  { slug: '04-abstract-factory', title: 'Abstract Factory Pattern', cat: 'CREATIONAL PATTERNS', group: 'creational' },
  { slug: '05-builder', title: 'Builder Pattern', cat: 'CREATIONAL PATTERNS', group: 'creational' },
  { slug: '06-prototype', title: 'Prototype Pattern', cat: 'CREATIONAL PATTERNS', group: 'creational' },
  { slug: '07-object-pool', title: 'Object Pool Pattern', cat: 'CREATIONAL PATTERNS', group: 'creational' },
  { slug: '08-adapter', title: 'Adapter Pattern', cat: 'STRUCTURAL PATTERNS', group: 'structural' },
  { slug: '09-bridge', title: 'Bridge Pattern', cat: 'STRUCTURAL PATTERNS', group: 'structural' },
  { slug: '10-composite', title: 'Composite Pattern', cat: 'STRUCTURAL PATTERNS', group: 'structural' },
  { slug: '11-decorator', title: 'Decorator Pattern', cat: 'STRUCTURAL PATTERNS', group: 'structural' },
  { slug: '12-facade', title: 'Facade Pattern', cat: 'STRUCTURAL PATTERNS', group: 'structural' },
  { slug: '13-flyweight', title: 'Flyweight Pattern', cat: 'STRUCTURAL PATTERNS', group: 'structural' },
  { slug: '14-proxy', title: 'Proxy Pattern', cat: 'STRUCTURAL PATTERNS', group: 'structural' },
  { slug: '15-strategy', title: 'Strategy Pattern', cat: 'BEHAVIORAL PATTERNS', group: 'behavioral' },
  { slug: '16-observer', title: 'Observer Pattern', cat: 'BEHAVIORAL PATTERNS', group: 'behavioral' },
  { slug: '17-command', title: 'Command Pattern', cat: 'BEHAVIORAL PATTERNS', group: 'behavioral' },
  { slug: '18-template-method', title: 'Template Method Pattern', cat: 'BEHAVIORAL PATTERNS', group: 'behavioral' },
  { slug: '19-state', title: 'State Pattern', cat: 'BEHAVIORAL PATTERNS', group: 'behavioral' },
  { slug: '20-chain-of-responsibility-and-middleware', title: 'Chain of Responsibility & Middleware', cat: 'BEHAVIORAL PATTERNS', group: 'behavioral' },
  { slug: '21-iterator', title: 'Iterator Pattern', cat: 'BEHAVIORAL PATTERNS', group: 'behavioral' },
  { slug: '22-mediator', title: 'Mediator Pattern', cat: 'BEHAVIORAL PATTERNS', group: 'behavioral' },
  { slug: '23-memento', title: 'Memento Pattern', cat: 'BEHAVIORAL PATTERNS', group: 'behavioral' },
  { slug: '24-visitor', title: 'Visitor Pattern', cat: 'BEHAVIORAL PATTERNS', group: 'behavioral' },
  { slug: '25-interpreter', title: 'Interpreter Pattern', cat: 'BEHAVIORAL PATTERNS', group: 'behavioral' },
  { slug: '26-dependency-injection-and-inversion-of-control', title: 'Dependency Injection & Inversion of Control', cat: 'ENTERPRISE PATTERNS', group: 'enterprise' },
  { slug: '27-repository-and-unit-of-work', title: 'Repository & Unit of Work', cat: 'ENTERPRISE PATTERNS', group: 'enterprise' },
  { slug: '28-null-object-and-specification', title: 'Null Object & Specification Patterns', cat: 'ENTERPRISE PATTERNS', group: 'enterprise' },
  { slug: '29-pattern-comparison-drills', title: 'Pattern Comparison Drills', cat: 'INTERVIEW PLAYBOOK', group: 'enterprise' },
  { slug: '30-patterns-inside-aspnet-core-and-python', title: 'Patterns Inside Production Python & Web Frameworks', cat: 'ENTERPRISE PATTERNS', group: 'enterprise' }
];

const INDIVIDUAL_DOCS = MODULES.map((m) => ({
  outPath: `${OUT_DIR}/pattern-${m.slug}.pdf`,
  title: m.title,
  subtitle: `Design Patterns in Depth (${m.slug.slice(0, 2)}) — Intent, Visual Story, Python Implementation & Interview Q&As`,
  category: m.cat,
  files: [`${BASE}/${m.slug}/README.md`],
}));

const byGroup = (g) => MODULES.filter((m) => m.group === g).map((m) => `${BASE}/${m.slug}/README.md`);

const CATEGORY_BOOKS = [
  {
    outPath: `${OUT_DIR}/patterns-creational-complete-guide.pdf`,
    title: 'Creational Design Patterns — Complete Guide',
    subtitle: 'Singleton, Factory Method, Abstract Factory, Builder, Prototype & Object Pool (Python)',
    category: 'LLD STUDY PACK — CREATIONAL',
    files: ['content/lld/06-creational-patterns/README.md', ...byGroup('creational')],
    extraMarkdown: PATTERN_EXTRAS.creationalMaster,
  },
  {
    outPath: `${OUT_DIR}/patterns-structural-complete-guide.pdf`,
    title: 'Structural Design Patterns — Complete Guide',
    subtitle: 'Adapter, Bridge, Composite, Decorator, Facade, Flyweight & Proxy (Python)',
    category: 'LLD STUDY PACK — STRUCTURAL',
    files: ['content/lld/07-structural-patterns/README.md', ...byGroup('structural')],
    extraMarkdown: PATTERN_EXTRAS.structuralMaster,
  },
  {
    outPath: `${OUT_DIR}/patterns-behavioral-complete-guide.pdf`,
    title: 'Behavioral Design Patterns — Complete Guide',
    subtitle: 'Strategy, Observer, Command, Template Method, State, CoR, Iterator, Mediator, Memento, Visitor & Interpreter',
    category: 'LLD STUDY PACK — BEHAVIORAL',
    files: [
      'content/lld/08-behavioral-patterns-i/README.md',
      'content/lld/09-behavioral-patterns-ii/README.md',
      ...byGroup('behavioral'),
    ],
    extraMarkdown: PATTERN_EXTRAS.behavioralMaster,
  },
  {
    outPath: `${OUT_DIR}/patterns-enterprise-and-drills-guide.pdf`,
    title: 'Enterprise Patterns & Comparison Drills — Complete Guide',
    subtitle: 'Interview Framework, DI & IoC, Repository & UoW, Null Object, Specification & Real-World Drills',
    category: 'LLD STUDY PACK — ENTERPRISE',
    files: byGroup('enterprise'),
    extraMarkdown: PATTERN_EXTRAS.enterpriseMaster,
  },
  {
    outPath: `${OUT_DIR}/design-patterns-complete-guide.pdf`,
    title: 'All Design Patterns — Complete Python Study Guide',
    subtitle: 'All 27+ GoF & Enterprise Patterns, Diagrams, Refactors, Drills & Master Decision Matrix',
    category: 'LLD STUDY PACK — DESIGN PATTERNS',
    files: [
      `${BASE}/README.md`,
      ...MODULES.map((m) => `${BASE}/${m.slug}/README.md`),
    ],
    extraMarkdown: `${PATTERN_EXTRAS.creationalMaster}\n\n${PATTERN_EXTRAS.structuralMaster}\n\n${PATTERN_EXTRAS.behavioralMaster}\n\n${PATTERN_EXTRAS.enterpriseMaster}`,
  },
];

async function main() {
  const allDocs = [...INDIVIDUAL_DOCS, ...CATEGORY_BOOKS];
  await withBrowser(async (browser) => {
    for (const doc of allDocs) {
      console.log(`Generating ${doc.outPath}...`);
      await buildPdf(browser, doc);
    }
  });
  console.log(`Done. Generated ${allDocs.length} Design Pattern PDFs.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
