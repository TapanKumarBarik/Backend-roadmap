// Rebuild the interview workbooks with the shared LLD renderer.
import { readFileSync } from 'node:fs';
import { buildPdf, withBrowser } from './gen-pdf.mjs';

/** @type {Array<[string, string, string, number]>} */
const volumes = [
  ['26-csharp-and-dotnet-interview/csharp-language-and-runtime', 'C# language and runtime', 'Copying, callbacks, collections, exceptions and concurrency', 12],
  ['26-csharp-and-dotnet-interview/dotnet-backend-interviews', 'ASP.NET Core and data access', 'The request pipeline, service lifetimes, EF Core and testing', 10],
  ['lld-object-design-interviews', 'Object design interviews', 'Value objects, design choices, class hierarchies and Python exercises', 15],
  ['lld-machine-coding-extensions', 'Machine coding and testing', 'State transitions, file systems, scheduling and test doubles', 11],
];

await withBrowser(async (browser) => {
  for (const [slug, title, subtitle, count] of volumes) {
    const file = new URL('../../content/lld/' + slug + '.md', import.meta.url);
    const sections = readFileSync(file, 'utf8').trim().split(/\n(?=# \d+(?:\.\d+)? · )/);
    if (sections.length !== count) throw new Error('Unexpected chapter count for ' + slug);
    const documents = sections.map((chapter) => chapter.split('### Interview revision')[0].trim());
    const review = sections.filter((s) => s.includes('### Interview revision')).map((chapter) => {
      const [main, questions] = chapter.split('### Interview revision');
      return '### ' + main.split('\n')[0].slice(2) + '\n\n' + questions.trim();
    });
    for (let i = 0; i < review.length; i += 4) {
      documents.push('# Interview revision · ' + (1 + i / 4) + '\n\n' + review.slice(i, i + 4).join('\n\n'));
    }
    // Keep long tables of contents to one page by listing chapter titles only.
    if (documents.length > 13) {
      for (const [index, doc] of documents.entries()) documents[index] = doc.replace(/^## /gm, '### ');
    }
    await buildPdf(browser, {
      outPath: 'webapp/public/notes/lld-study-pack/' + slug.split('/').pop() + '.pdf',
      category: 'LOW-LEVEL DESIGN', edition: review.length ? 'C# Edition' : 'Interview Edition', title, subtitle, documents,
    });
  }
});
