import fs from 'node:fs';
import path from 'node:path';
import { CONTENT_ROOT, CURRICULA, ROOT } from './config.mjs';
import { readText } from './content.mjs';

const dirs = (p) => (fs.existsSync(p) ? fs.readdirSync(p, { withFileTypes: true }) : [])
  .filter((d) => d.isDirectory() && /^\d\d-/.test(d.name))
  .map((d) => d.name)
  .sort();

function listModulePaths() {
  const out = [];
  for (const cur of CURRICULA) {
    for (const t of dirs(path.join(CONTENT_ROOT, cur))) {
      const tdir = path.join(CONTENT_ROOT, cur, t);
      const subs = dirs(tdir);
      const mods = subs.length
        ? subs.map((m) => `${cur}/${t}/${m}/README.md`)
        : (fs.existsSync(path.join(tdir, 'README.md')) ? [`${cur}/${t}/README.md`] : []);
      for (const m of mods) {
        if (fs.existsSync(path.join(CONTENT_ROOT, m))) out.push(m);
      }
    }
  }
  return out;
}

function cleanText(raw) {
  return String(raw || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitSections(markdown) {
  const norm = markdown.replace(/\r\n/g, '\n');
  const lines = norm.split('\n');
  const sections = [];
  let heading = '';
  let body = [];
  for (const line of lines) {
    const h2 = line.match(/^##\s+(.+)$/);
    if (h2) {
      if (heading || body.length) sections.push({ heading, body: body.join('\n') });
      heading = h2[1].trim();
      body = [];
    } else {
      body.push(line);
    }
  }
  if (heading || body.length) sections.push({ heading, body: body.join('\n') });
  return sections;
}

export function extractGlossaryCards(sectionBody) {
  const cards = [];
  const lines = sectionBody.split('\n');

  for (const line of lines) {
    const bullet = line.match(/^\s*[-*]\s+\*\*([^*]+?)\*\*\s*(?:[:—–-]\s*|\s+—\s+|\s+-\s+|\s+)(.+)$/);
    if (bullet) {
      const front = cleanText(bullet[1]).replace(/:$/, '').trim();
      const back = cleanText(bullet[2]);
      if (front && back) cards.push({ kind: 'glossary', front, back });
    }
  }

  const tableRows = lines.filter((l) => /^\s*\|/.test(l) && !/^\s*\|\s*:?-+/.test(l));
  if (tableRows.length > 1) {
    for (const row of tableRows.slice(1)) {
      const cells = row.split('|').slice(1, -1).map((c) => cleanText(c));
      if (cells.length >= 2 && cells[0] && cells[1]) {
        cards.push({ kind: 'glossary', front: cells[0].replace(/:$/, '').trim(), back: cells[1] });
      }
    }
  }

  return cards;
}

/**
 * A "Key takeaways" section: bullets written as `- **A question?** the fact the lesson proves.` Each bullet is a card whose front is the
 * bold question and whose back is the sentence after it, so it is studied the way a checkpoint is (a question card, flip to the answer).
 */
export function extractTakeawayCards(sectionBody) {
  return extractGlossaryCards(sectionBody)
    .filter((c) => c.kind === 'glossary')
    .map((c) => ({ kind: 'quiz', front: c.front, back: c.back }));
}

export function extractQuizDetailsCards(sectionBody) {
  const cards = [];
  const re = /<details>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/gi;
  let match;
  while ((match = re.exec(sectionBody)) !== null) {
    const summary = cleanText(match[1]);
    const inner = match[2].trim();
    const ansMatch = inner.match(/\*\*(?:Answer|Correct Analysis|Solution|Explanation):?\*\*\s*([\s\S]*)$/i);
    let front = summary;
    let back = cleanText(inner);
    if (ansMatch) {
      const before = cleanText(inner.slice(0, ansMatch.index));
      if (before) front = before.length > summary.length ? before : `${summary}: ${before}`;
      back = cleanText(ansMatch[1]);
    }
    if (front && back && front.length <= 500 && back.length <= 1200) {
      cards.push({ kind: 'quiz', front, back });
    }
  }
  return cards;
}

function loadPracticeQuizzesByModule() {
  const file = path.join(ROOT, 'api', 'generated', 'practice-content.json');
  const byModule = new Map();
  if (!fs.existsSync(file)) return byModule;
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const quiz of Object.values(data.quizzes || {})) {
    if (!quiz.module) continue;
    const list = byModule.get(quiz.module) || [];
    for (const q of quiz.questions || []) {
      const answerIds = new Set(q.answer || []);
      const answerText = (q.options || [])
        .filter((o) => answerIds.has(o.id))
        .map((o) => cleanText(o.text))
        .join('; ');
      const back = [answerText, cleanText(q.explanation)].filter(Boolean).join(' — ');
      const front = cleanText(q.prompt);
      if (front && back) list.push({ kind: 'quiz', front, back });
    }
    byModule.set(quiz.module, list);
  }
  return byModule;
}

export function extractAllLessonCards() {
  const quizzesByModule = loadPracticeQuizzesByModule();
  const modules = {};
  const problems = [];
  let totalCards = 0;

  for (const modPath of listModulePaths()) {
    const text = readText(path.join(CONTENT_ROOT, modPath));
    const sections = splitSections(text);
    const cards = [];
    const seenFront = new Set();

    const pushUnique = (card) => {
      const key = `${card.kind}:${card.front.toLowerCase()}`;
      if (seenFront.has(key)) return;
      seenFront.add(key);
      const id = `${card.kind[0]}${cards.length + 1}`;
      cards.push({ id, kind: card.kind, front: card.front, back: card.back });
    };

    for (const c of quizzesByModule.get(modPath) || []) pushUnique(c);

    for (const sec of sections) {
      if (/\bGlossary\b/i.test(sec.heading)) {
        const gCards = extractGlossaryCards(sec.body);
        if (gCards.length === 0) {
          problems.push(`${modPath}: Glossary section "## ${sec.heading}" yielded 0 cards`);
        }
        for (const c of gCards) pushUnique(c);
      } else if (/^Key\s+takeaways\b/i.test(sec.heading)) {
        for (const c of extractTakeawayCards(sec.body)) pushUnique(c);
      } else if (/\b(?:Quiz|Checkpoints?|Self-Check|Practice\s+Questions?|Check\s+Your\s+Understanding)\b/i.test(sec.heading)) {
        for (const c of extractQuizDetailsCards(sec.body)) pushUnique(c);
      }
    }

    if (cards.length > 0) {
      modules[modPath] = cards;
      totalCards += cards.length;
    }
  }

  return {
    modules,
    problems,
    stats: {
      moduleCount: Object.keys(modules).length,
      totalCards
    },
    outputPath: path.join(ROOT, 'dist', 'lesson-cards.json')
  };
}
