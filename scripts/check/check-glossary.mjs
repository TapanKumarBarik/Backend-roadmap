#!/usr/bin/env node
// Checks content/glossary.json (the page /glossary/): every term has a definition of a sensible length, a group that exists, a lesson that is written (not a placeholder), and related terms
// that are in the glossary. The rules are in scripts/lib/glossaryPage.mjs. Part of `npm run check`.
import { loadGlossary, glossaryProblems } from '../lib/glossaryPage.mjs';

const doc = loadGlossary();
const problems = glossaryProblems(doc);
if (problems.length) {
  console.error(`check-glossary: ${problems.length} problem(s) in content/glossary.json:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`check-glossary: ${doc.terms.length} terms in ${doc.groups.length} groups, ${doc.terms.filter((t) => t.lesson).length} linked to a written lesson OK`);
